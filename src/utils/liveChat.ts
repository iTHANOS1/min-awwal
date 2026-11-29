/**
 * محرك الربط الحي لشات البث المباشر (Kick & Twitch) لمنصة «من أول»
 * يربط مباشرة مع WebSockets الرسمية لرصد رسائل المشاهدين لحظياً بدون وسيط خارجي.
 */

export interface LiveChatMessage {
  id: string;
  user: string;
  text: string;
  color?: string;
  badges?: string[];
  platform: 'Kick' | 'Twitch' | 'Manual';
  timestamp: number;
  isWinner?: boolean;
}

export interface KickChannelInfo {
  slug: string;
  channelId: number;
  chatroomId: number;
  username: string;
  profilePic?: string;
  isLive: boolean;
  viewerCount?: number;
  title?: string;
}

export interface KickConnectionCredentials {
  appKey: string;
  cluster: string;
}

const DEFAULT_KICK_PUSHER_KEY = '34bf7a0ff419a2a775b9';
const DEFAULT_KICK_CLUSTER = 'us2';

/**
 * تنظيف وتصفية مدخلات اسم القناة (رابط كامل، اسم مستخدم، أو معرف الغرفة)
 */
export function cleanKickSlug(rawInput: string): string {
  let cleaned = String(rawInput || '').trim();
  cleaned = cleaned.replace(/^(https?:\/\/)?(www\.)?kick\.com\//i, '');
  cleaned = cleaned.replace(/^@/, '');
  cleaned = cleaned.split('/')[0].split('?')[0].trim();
  return cleaned;
}

/**
 * جلب بيانات قناة Kick ورقم غرفة الشات (Chatroom ID)
 */
export async function resolveKickChannel(rawInput: string): Promise<KickChannelInfo> {
  const slug = cleanKickSlug(rawInput);
  if (!slug) {
    throw new Error('يرجى إدخال اسم مستخدم أو رابط قناة Kick.');
  }

  // إذا أدخل المستخدم رقماً مباشراً لغرفة الشات
  if (/^\d{4,12}$/.test(slug)) {
    const numericId = parseInt(slug, 10);
    return {
      slug: `channel_${numericId}`,
      channelId: numericId,
      chatroomId: numericId,
      username: `غرفة ${numericId}`,
      isLive: true,
    };
  }

  // محاولة الجلب المباشر أولاً (Kick تدعم CORS)
  const endpoints = [
    `https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`,
    `/api/kick/channel/${encodeURIComponent(slug)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(`https://kick.com/api/v2/channels/${slug}`)}`,
  ];

  for (const url of endpoints) {
    try {
      const resp = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (data && (data.id || data.chatroom?.id)) {
        return {
          slug: data.slug || slug,
          channelId: data.id || data.chatroom?.channel_id || 0,
          chatroomId: data.chatroom?.id || data.id,
          username: data.user?.username || data.slug || slug,
          profilePic: data.user?.profile_pic || data.profile_pic,
          isLive: Boolean(data.livestream),
          viewerCount: data.livestream?.viewer_count || 0,
          title: data.livestream?.session_title,
        };
      }
    } catch {
      // try next endpoint
    }
  }

  throw new Error(
    `تعذّر العثور على قناة Kick باسم «${slug}». تأكد من كتابة اسم المستخدم بشكل صحيح كما يظهر في رابط kick.com/${slug}`
  );
}

/**
 * جلب أحدث مفاتيح Pusher الخاصة بـ Kick ديناميكياً لتجنب أي انقطاع
 */
export async function fetchKickPusherCredentials(
  channelId?: number
): Promise<KickConnectionCredentials> {
  if (!channelId) {
    return { appKey: DEFAULT_KICK_PUSHER_KEY, cluster: DEFAULT_KICK_CLUSTER };
  }

  try {
    const endpoints = [
      `https://web.kick.com/api/v1/realtime/channels/${channelId}/chat/connection`,
      `/api/kick/connection/${channelId}`,
    ];

    for (const url of endpoints) {
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: { id: `min-awwal-${Date.now()}`, type: 'web' },
            capabilities: { accepted_providers: [{ provider: 'pusher' }] },
          }),
        });
        if (!resp.ok) continue;
        const json = await resp.json();
        const connection = json?.data?.connections?.find((c: any) => c.provider === 'pusher');
        if (connection?.credentials?.app_key) {
          return {
            appKey: connection.credentials.app_key,
            cluster: connection.credentials.cluster || DEFAULT_KICK_CLUSTER,
          };
        }
      } catch {
        // try next endpoint
      }
    }
  } catch {
    // fallback
  }

  return { appKey: DEFAULT_KICK_PUSHER_KEY, cluster: DEFAULT_KICK_CLUSTER };
}

/**
 * تنظيف رسائل Kick من وسوم الرموز التعبيرية الداخلية [emote:123:name]
 */
export function formatKickEmotes(rawText: string): string {
  if (!rawText) return '';
  return rawText.replace(/\[emote:\d+:([a-zA-Z0-9_-]+)\]/g, ':$1:').trim();
}

/**
 * تنظيف نص الرسالة تماماً من الإيموجيز والرموز لمطابقة الإجابة
 */
export function stripKickEmotesForMatching(rawText: string): string {
  if (!rawText) return '';
  return rawText.replace(/\[emote:\d+:[^\]]+\]/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface ConnectKickChatOptions {
  chatroomId: number;
  credentials?: KickConnectionCredentials;
  onConnected?: () => void;
  onDisconnected?: () => void;
  onError?: (err: any) => void;
  onMessage: (msg: LiveChatMessage) => void;
}

/**
 * فتح اتصال حي ومباشر مع شات Kick عبر Pusher WebSocket
 */
export function connectKickChat(options: ConnectKickChatOptions): () => void {
  const { chatroomId, credentials, onConnected, onDisconnected, onError, onMessage } = options;
  const appKey = credentials?.appKey || DEFAULT_KICK_PUSHER_KEY;
  const cluster = credentials?.cluster || DEFAULT_KICK_CLUSTER;

  let ws: WebSocket | null = null;
  let isClosedManually = false;
  let reconnectTimer: any = null;

  function connect() {
    if (isClosedManually) return;

    try {
      const wsUrl = `wss://ws-${cluster}.pusher.com/app/${appKey}?protocol=7&client=js&version=7.6.0&flash=false`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        // Pusher ينتظر حدث connection_established، ولكن يمكننا إرسال الاشتراك أيضاً
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);

          // الرد على ping Pusher للحفاظ على استمرارية الاتصال دون انقطاع
          if (payload.event === 'pusher:ping') {
            ws?.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
            return;
          }

          if (payload.event === 'pusher:connection_established') {
            // الاشتراك في غرفة الشات الخاصة بالقناة
            ws?.send(
              JSON.stringify({
                event: 'pusher:subscribe',
                data: { auth: '', channel: `chatrooms.${chatroomId}.v2` },
              })
            );
            return;
          }

          if (payload.event === 'pusher_internal:subscription_succeeded') {
            onConnected?.();
            return;
          }

          // رسائل الشات الحية
          if (
            payload.event === 'App\\Events\\ChatMessageEvent' ||
            payload.event === 'App\\Events\\ChatMessageSentEvent' ||
            payload.event?.includes('ChatMessage')
          ) {
            const rawData =
              typeof payload.data === 'string' ? JSON.parse(payload.data) : payload.data;
            const senderObj = rawData.sender || rawData.user || {};
            const username = senderObj.username || senderObj.slug || 'مشاهد';
            const rawContent = rawData.content || rawData.message || '';
            const color = senderObj.identity?.color || undefined;

            const badges: string[] = [];
            if (Array.isArray(senderObj.identity?.badges)) {
              senderObj.identity.badges.forEach((b: any) => {
                if (b.type) badges.push(b.type);
              });
            }

            const cleanText = formatKickEmotes(rawContent);

            onMessage({
              id: `kick-${rawData.id || Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              user: username,
              text: cleanText,
              color,
              badges,
              platform: 'Kick',
              timestamp: Date.now(),
            });
          }
        } catch {
          // ignore parsing error
        }
      };

      ws.onerror = (err) => {
        onError?.(err);
      };

      ws.onclose = () => {
        onDisconnected?.();
        if (!isClosedManually) {
          // إعادة الاتصال التلقائي بعد ثانيتين
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    } catch (err) {
      onError?.(err);
      if (!isClosedManually) {
        reconnectTimer = setTimeout(connect, 3000);
      }
    }
  }

  connect();

  return () => {
    isClosedManually = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
    ws = null;
  };
}

export interface ConnectTwitchChatOptions {
  channel: string;
  onConnected?: () => void;
  onDisconnected?: () => void;
  onError?: (err: any) => void;
  onMessage: (msg: LiveChatMessage) => void;
}

/**
 * فتح اتصال حي ومباشر مع شات Twitch عبر IRC WebSocket
 */
export function connectTwitchChat(options: ConnectTwitchChatOptions): () => void {
  const { channel, onConnected, onDisconnected, onError, onMessage } = options;
  const cleanChan = channel
    .toLowerCase()
    .replace(/^(https?:\/\/)?(www\.)?twitch\.tv\//i, '')
    .replace(/^[#@]/, '')
    .split('/')[0]
    .split('?')[0]
    .trim();
  if (!cleanChan) return () => {};

  let ws: WebSocket | null = null;
  let isClosedManually = false;
  let reconnectTimer: any = null;

  function connect() {
    if (isClosedManually) return;
    try {
      ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');

      ws.onopen = () => {
        const anonNick = `justinfan${Math.floor(10000 + Math.random() * 89999)}`;
        ws?.send('CAP REQ :twitch.tv/tags twitch.tv/commands\r\n');
        ws?.send('PASS SCHMOOPIE\r\n');
        ws?.send(`NICK ${anonNick}\r\n`);
        ws?.send(`JOIN #${cleanChan}\r\n`);
      };

      ws.onmessage = (event) => {
        const lines = String(event.data || '').split('\r\n');
        for (const line of lines) {
          if (!line) continue;
          if (line.startsWith('PING')) {
            ws?.send('PONG :tmi.twitch.tv\r\n');
            continue;
          }

          if (line.includes(' 366 ') || line.includes(' 353 ')) {
            onConnected?.();
            continue;
          }

          // Parse PRIVMSG
          const privIdx = line.indexOf('PRIVMSG');
          if (privIdx !== -1) {
            let color: string | undefined = undefined;
            const colorMatch = line.match(/color=([^;]+)/);
            if (colorMatch && colorMatch[1]) color = colorMatch[1];

            const nickMatch = line.match(/:([^!]+)!/);
            const user = nickMatch ? nickMatch[1] : 'مشاهد';

            const colonIdx = line.indexOf(' :', privIdx);
            const text = colonIdx !== -1 ? line.slice(colonIdx + 2).trim() : '';

            if (text) {
              onMessage({
                id: `twitch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                user,
                text,
                color,
                platform: 'Twitch',
                timestamp: Date.now(),
              });
            }
          }
        }
      };

      ws.onerror = (err) => onError?.(err);
      ws.onclose = () => {
        onDisconnected?.();
        if (!isClosedManually) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    } catch (err) {
      onError?.(err);
      if (!isClosedManually) {
        reconnectTimer = setTimeout(connect, 3000);
      }
    }
  }

  connect();

  return () => {
    isClosedManually = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
    ws = null;
  };
}
