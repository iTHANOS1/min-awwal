/**
 * محرك اللعب الجماعي الحقيقي (Multiplayer) لمنصة «من أول»
 * يعمل مباشرة على المواقع الساكنة مثل GitHub Pages بدون خادم خلفي مدفوع،
 * عبر قنوات WebSocket السحابية (MQTT over WSS مع تبديل تلقائي للوسيط) + BroadcastChannel للتبويبات المحلية،
 * مع تشفير طرف إلى طرف (ECDH P-256 + AES-GCM) لحماية الأدوار السرية في لعبة المافيا.
 */

export type MultiplayerGameType =
  | 'mafia'
  | 'letters'
  | 'lies'
  | 'outsider'
  | 'bomb'
  | 'scale'
  | 'whoami'
  | 'radar';
export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type BrokerId = 'e' | 'h';

const BROKER_URLS: Record<BrokerId, string> = {
  e: 'wss://broker.emqx.io:8084/mqtt',
  h: 'wss://broker.hivemq.com:8884/mqtt',
};

const TOPIC_PREFIX = 'min-awwal/mp/v1';

export function generateRoomCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function normalizeRoomCode(raw: string): string {
  let str = String(raw || '').trim();
  // Convert Eastern Arabic (٠-٩) and Persian (۰-۹) digits to Western digits
  str = str
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  // If a full invite URL or hash URL was pasted into the code field, extract ?room=...
  const roomMatch = str.match(/[?&#]room=([^&#\s]+)/i);
  if (roomMatch && roomMatch[1]) {
    str = decodeURIComponent(roomMatch[1]);
  }
  return str
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

/**
 * استخراج معرّف الغرفة والوسيط من الرابط الحالي (يدعم HashRouter و BrowserRouter معاً)
 */
export function getRoomParamsFromLocation(searchParams?: URLSearchParams): {
  room: string;
  broker: BrokerId;
} {
  let room = searchParams?.get('room') || '';
  let broker = (searchParams?.get('b') || '') as string;

  if (!room && typeof window !== 'undefined') {
    const winSearch = new URLSearchParams(window.location.search);
    room = winSearch.get('room') || '';
    if (!broker) broker = winSearch.get('b') || '';

    if (!room && window.location.hash.includes('?')) {
      const hashQs = window.location.hash.slice(window.location.hash.indexOf('?'));
      const hashParams = new URLSearchParams(hashQs);
      room = hashParams.get('room') || '';
      if (!broker) broker = hashParams.get('b') || '';
    }
  }

  return {
    room: normalizeRoomCode(room),
    broker: broker === 'h' ? 'h' : 'e',
  };
}

/**
 * بناء رابط الدعوة المباشر المناسب للبيئة الحالية (GitHub Pages أو محلي)
 */
export function buildInviteUrl(
  routePath: string,
  roomCode: string,
  broker: BrokerId = 'e',
  extra?: Record<string, string>
): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const cleanPath = routePath.startsWith('/') ? routePath : `/${routePath}`;
  const params = new URLSearchParams({ room: roomCode });
  if (broker !== 'e') params.set('b', broker);
  if (extra) {
    Object.entries(extra).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
  }
  const useHash =
    window.location.hostname.endsWith('github.io') || window.location.hash.startsWith('#/');

  return useHash
    ? `${origin}${base}/#${cleanPath}?${params.toString()}`
    : `${origin}${base}${cleanPath}?${params.toString()}`;
}

/**
 * معرّف فريد ثابت للتبويب الواحد عبر sessionStorage (حتى لا يتداخل تبويبان في نفس المتصفح عند التجربة!)
 */
export function getTabClientId(scope = 'global'): string {
  const key = `min_awwal_tab_client_id_${scope}`;
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function saveRoomSession<T>(game: MultiplayerGameType, roomCode: string, role: 'host' | 'guest', data: T): void {
  try {
    sessionStorage.setItem(`min_awwal_mp_${game}_${roomCode}_${role}`, JSON.stringify(data));
  } catch {
    // ignore storage limits
  }
}

export function loadRoomSession<T>(game: MultiplayerGameType, roomCode: string, role: 'host' | 'guest'): T | null {
  try {
    const raw = sessionStorage.getItem(`min_awwal_mp_${game}_${roomCode}_${role}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function clearRoomSession(game: MultiplayerGameType, roomCode: string, role?: 'host' | 'guest'): void {
  try {
    if (role) {
      sessionStorage.removeItem(`min_awwal_mp_${game}_${roomCode}_${role}`);
    } else {
      sessionStorage.removeItem(`min_awwal_mp_${game}_${roomCode}_host`);
      sessionStorage.removeItem(`min_awwal_mp_${game}_${roomCode}_guest`);
    }
  } catch {
    // ignore
  }
}

// ==================== WebCrypto ECDH + AES-GCM (Zero-Leak Secret Payloads) ====================

export interface PeerCryptoContext {
  supported: boolean;
  publicJwk: JsonWebKey | null;
  privateKey: CryptoKey | null;
}

export interface EncryptedEnvelope {
  alg: 'ecdh-aes' | 'obf';
  senderPublicJwk?: JsonWebKey | null;
  iv?: string;
  ciphertext: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

export async function createPeerCryptoContext(): Promise<PeerCryptoContext> {
  try {
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
      const pair = await window.crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveKey']
      );
      const publicJwk = await window.crypto.subtle.exportKey('jwk', pair.publicKey);
      return { supported: true, publicJwk, privateKey: pair.privateKey };
    }
  } catch {
    // fallback below
  }
  return { supported: false, publicJwk: null, privateKey: null };
}

export async function encryptSecretPayload(
  payload: unknown,
  senderCtx: PeerCryptoContext | null,
  recipientPublicJwk: JsonWebKey | null | undefined,
  fallbackSecret: string
): Promise<EncryptedEnvelope> {
  const rawBytes = textEncoder.encode(JSON.stringify(payload));
  if (senderCtx?.supported && senderCtx.privateKey && recipientPublicJwk && window.crypto?.subtle) {
    try {
      const peerKey = await window.crypto.subtle.importKey(
        'jwk',
        recipientPublicJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        []
      );
      const aesKey = await window.crypto.subtle.deriveKey(
        { name: 'ECDH', public: peerKey },
        senderCtx.privateKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt']
      );
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: toArrayBuffer(iv) },
        aesKey,
        toArrayBuffer(rawBytes)
      );
      return {
        alg: 'ecdh-aes',
        senderPublicJwk: senderCtx.publicJwk,
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(encrypted)),
      };
    } catch {
      // fallback below
    }
  }

  // Graceful obfuscated fallback for insecure LAN HTTP contexts
  const keyBytes = textEncoder.encode(fallbackSecret || 'min-awwal-fallback');
  const out = new Uint8Array(rawBytes.length);
  for (let i = 0; i < rawBytes.length; i++) {
    out[i] = rawBytes[i] ^ keyBytes[i % keyBytes.length];
  }
  return { alg: 'obf', ciphertext: bytesToBase64(out) };
}

export async function decryptSecretPayload<T>(
  envelope: EncryptedEnvelope,
  receiverCtx: PeerCryptoContext | null,
  fallbackSecret: string
): Promise<T | null> {
  try {
    if (
      envelope.alg === 'ecdh-aes' &&
      envelope.senderPublicJwk &&
      envelope.iv &&
      receiverCtx?.supported &&
      receiverCtx.privateKey &&
      window.crypto?.subtle
    ) {
      const peerKey = await window.crypto.subtle.importKey(
        'jwk',
        envelope.senderPublicJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        []
      );
      const aesKey = await window.crypto.subtle.deriveKey(
        { name: 'ECDH', public: peerKey },
        receiverCtx.privateKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );
      const decrypted = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(envelope.iv)) },
        aesKey,
        toArrayBuffer(base64ToBytes(envelope.ciphertext))
      );
      return JSON.parse(textDecoder.decode(new Uint8Array(decrypted))) as T;
    }

    if (envelope.alg === 'obf') {
      const cipher = base64ToBytes(envelope.ciphertext);
      const keyBytes = textEncoder.encode(fallbackSecret || 'min-awwal-fallback');
      const out = new Uint8Array(cipher.length);
      for (let i = 0; i < cipher.length; i++) {
        out[i] = cipher[i] ^ keyBytes[i % keyBytes.length];
      }
      return JSON.parse(textDecoder.decode(out)) as T;
    }
  } catch {
    return null;
  }
  return null;
}

// ==================== Minimal Pure-WebSocket MQTT 3.1.1 Transport ====================

function encodeRemainingLength(len: number): number[] {
  const bytes: number[] = [];
  let n = len;
  do {
    let digit = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) digit |= 0x80;
    bytes.push(digit);
  } while (n > 0);
  return bytes;
}

function encodeMqttString(str: string): Uint8Array {
  const utf8 = textEncoder.encode(str);
  const out = new Uint8Array(2 + utf8.length);
  out[0] = (utf8.length >> 8) & 0xff;
  out[1] = utf8.length & 0xff;
  out.set(utf8, 2);
  return out;
}

function buildMqttConnectPacket(clientId: string): ArrayBuffer {
  // Variable header: Protocol Name "MQTT", Level 4 (3.1.1), Flags 0x02 (Clean Session), KeepAlive 25s
  const vh = new Uint8Array([0, 4, 77, 81, 84, 84, 4, 0x02, 0, 25]);
  const cid = encodeMqttString(clientId);
  const rem = encodeRemainingLength(vh.length + cid.length);
  const out = new Uint8Array(new ArrayBuffer(1 + rem.length + vh.length + cid.length));
  let pos = 0;
  out[pos++] = 0x10;
  out.set(rem, pos);
  pos += rem.length;
  out.set(vh, pos);
  pos += vh.length;
  out.set(cid, pos);
  return out.buffer;
}

function buildMqttSubscribePacket(packetId: number, topic: string): ArrayBuffer {
  const topicBytes = encodeMqttString(topic);
  const bodyLen = 2 + topicBytes.length + 1;
  const rem = encodeRemainingLength(bodyLen);
  const out = new Uint8Array(new ArrayBuffer(1 + rem.length + bodyLen));
  let pos = 0;
  out[pos++] = 0x82;
  out.set(rem, pos);
  pos += rem.length;
  out[pos++] = (packetId >> 8) & 0xff;
  out[pos++] = packetId & 0xff;
  out.set(topicBytes, pos);
  pos += topicBytes.length;
  out[pos] = 0; // QoS 0
  return out.buffer;
}

function buildMqttPublishPacket(topic: string, payloadStr: string, retain = false): ArrayBuffer {
  const topicBytes = encodeMqttString(topic);
  const payloadBytes = textEncoder.encode(payloadStr);
  const rem = encodeRemainingLength(topicBytes.length + payloadBytes.length);
  const out = new Uint8Array(new ArrayBuffer(1 + rem.length + topicBytes.length + payloadBytes.length));
  let pos = 0;
  out[pos++] = retain ? 0x31 : 0x30;
  out.set(rem, pos);
  pos += rem.length;
  out.set(topicBytes, pos);
  pos += topicBytes.length;
  out.set(payloadBytes, pos);
  return out.buffer;
}

interface ParsedMqttPacket {
  type: number;
  topic?: string;
  msg?: string;
}

function parseMqttPackets(buf: Uint8Array): { packets: ParsedMqttPacket[]; rest: Uint8Array } {
  const packets: ParsedMqttPacket[] = [];
  let offset = 0;

  while (offset < buf.length) {
    const header = buf[offset];
    let mult = 1;
    let remLen = 0;
    let idx = offset + 1;
    let byte = 0;
    let headerComplete = false;

    while (idx < buf.length) {
      byte = buf[idx++];
      remLen += (byte & 127) * mult;
      mult *= 128;
      if ((byte & 128) === 0) {
        headerComplete = true;
        break;
      }
      if (mult > 2097152) {
        return { packets, rest: new Uint8Array(0) };
      }
    }

    if (!headerComplete || idx + remLen > buf.length) {
      return { packets, rest: buf.slice(offset) };
    }

    const type = (header >> 4) & 0x0f;
    const body = buf.slice(idx, idx + remLen);

    if (type === 3 && body.length >= 2) {
      const tLen = (body[0] << 8) | body[1];
      const topic = textDecoder.decode(body.slice(2, 2 + tLen));
      let msgStart = 2 + tLen;
      if ((header & 0x06) > 0) msgStart += 2;
      const msg = textDecoder.decode(body.slice(msgStart));
      packets.push({ type, topic, msg });
    } else {
      packets.push({ type });
    }

    offset = idx + remLen;
  }

  return { packets, rest: new Uint8Array(0) };
}

export interface RoomEnvelope<T = unknown> {
  id: string;
  senderId: string;
  type: string;
  payload: T;
  ts: number;
}

export interface RoomChannel {
  clientId: string;
  broker: BrokerId;
  send: <T>(type: string, payload: T, channelRole?: 'host' | 'guest') => void;
  close: () => void;
}

export interface ConnectRoomOptions {
  game: MultiplayerGameType;
  roomCode: string;
  role: 'host' | 'guest';
  clientId: string;
  preferredBroker?: BrokerId;
  onStatus?: (status: ConnectionStatus, broker: BrokerId) => void;
  onMessage: (envelope: RoomEnvelope, subTopic: string) => void;
}

export function connectRoomChannel(opts: ConnectRoomOptions): RoomChannel {
  const { game, roomCode, role, clientId, onStatus, onMessage } = opts;
  const normalizedCode = normalizeRoomCode(roomCode);
  const baseTopic = `${TOPIC_PREFIX}/${game}/${normalizedCode}`;
  const seenMsgIds = new Set<string>();
  const pendingQueue: { role: 'host' | 'guest'; raw: string }[] = [];

  let activeBroker: BrokerId = opts.preferredBroker || 'e';
  let ws: WebSocket | null = null;
  let subscribed = false;
  let closedByUser = false;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pingInterval: ReturnType<typeof setInterval> | null = null;
  let connectTimeout: ReturnType<typeof setTimeout> | null = null;
  let accBuffer: Uint8Array = new Uint8Array(0);

  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(`min_awwal_mp_${game}_${normalizedCode}`);
      bc.onmessage = (ev) => {
        const env = ev.data as RoomEnvelope;
        if (!env?.id || env.senderId === clientId) return;
        if (seenMsgIds.has(env.id)) return;
        seenMsgIds.add(env.id);
        if (seenMsgIds.size > 400) {
          const first = seenMsgIds.values().next().value;
          if (first) seenMsgIds.delete(first);
        }
        onMessage(env, 'local');
      };
    }
  } catch {
    bc = null;
  }

  const cleanupTimers = () => {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (pingInterval) clearInterval(pingInterval);
    if (connectTimeout) clearTimeout(connectTimeout);
    reconnectTimer = null;
    pingInterval = null;
    connectTimeout = null;
  };

  const openSocket = (brokerToUse: BrokerId) => {
    if (closedByUser) return;
    cleanupTimers();
    activeBroker = brokerToUse;
    subscribed = false;
    accBuffer = new Uint8Array(0);
    onStatus?.(reconnectAttempts === 0 ? 'connecting' : 'reconnecting', activeBroker);

    const mqttClientId = `ma_${game[0]}_${normalizedCode}_${clientId.slice(-6)}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;

    try {
      ws = new WebSocket(BROKER_URLS[activeBroker], 'mqtt');
      ws.binaryType = 'arraybuffer';
    } catch {
      scheduleReconnect();
      return;
    }

    connectTimeout = setTimeout(() => {
      if (!subscribed && !closedByUser) {
        try {
          ws?.close();
        } catch {
          // ignore
        }
      }
    }, 6000);

    ws.onopen = () => {
      if (closedByUser || !ws) return;
      ws.send(buildMqttConnectPacket(mqttClientId));
    };

    ws.onmessage = (ev) => {
      if (closedByUser || !(ev.data instanceof ArrayBuffer)) return;
      const chunk = new Uint8Array(ev.data);
      const merged = new Uint8Array(accBuffer.length + chunk.length);
      merged.set(accBuffer);
      merged.set(chunk, accBuffer.length);

      const { packets, rest } = parseMqttPackets(merged);
      accBuffer = rest;

      for (const pkt of packets) {
        if (pkt.type === 2) {
          // CONNACK
          ws?.send(buildMqttSubscribePacket(1, `${baseTopic}/+`));
        } else if (pkt.type === 9) {
          // SUBACK
          if (connectTimeout) clearTimeout(connectTimeout);
          subscribed = true;
          reconnectAttempts = 0;
          onStatus?.('connected', activeBroker);

          // Flush queued outbound messages
          while (pendingQueue.length > 0 && ws?.readyState === WebSocket.OPEN) {
            const item = pendingQueue.shift()!;
            ws.send(buildMqttPublishPacket(`${baseTopic}/${item.role}`, item.raw));
          }

          if (pingInterval) clearInterval(pingInterval);
          pingInterval = setInterval(() => {
            if (ws?.readyState === WebSocket.OPEN) {
              ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
            }
          }, 15000);
        } else if (pkt.type === 3 && pkt.msg) {
          try {
            const env = JSON.parse(pkt.msg) as RoomEnvelope;
            if (!env?.id || env.senderId === clientId) continue;
            if (seenMsgIds.has(env.id)) continue;
            seenMsgIds.add(env.id);
            if (seenMsgIds.size > 400) {
              const first = seenMsgIds.values().next().value;
              if (first) seenMsgIds.delete(first);
            }
            const sub = pkt.topic?.split('/').pop() || 'unknown';
            onMessage(env, sub);
          } catch {
            // ignore malformed JSON
          }
        }
      }
    };

    ws.onerror = () => {
      // handled cleanly in onclose
    };

    ws.onclose = () => {
      cleanupTimers();
      subscribed = false;
      if (!closedByUser) {
        scheduleReconnect();
      }
    };
  };

  const scheduleReconnect = () => {
    if (closedByUser) return;
    reconnectAttempts += 1;
    onStatus?.('reconnecting', activeBroker);
    // Stay on consistent EMQX primary during initial retries so Host and manual-code Guests
    // stay on the exact same broker; fall back to HiveMQ only if EMQX is unreachable (attempt 3).
    let nextBroker = activeBroker;
    if (reconnectAttempts === 3 && activeBroker === 'e') {
      nextBroker = 'h';
    } else if (reconnectAttempts === 6 && activeBroker === 'h') {
      nextBroker = 'e';
    }
    const delayMs = Math.min(8000, 900 * Math.min(6, reconnectAttempts));
    reconnectTimer = setTimeout(() => {
      openSocket(nextBroker);
    }, delayMs);
  };

  // Immediately wake & verify/reconnect socket when user returns to browser tab on mobile/desktop
  const handleWakeSignal = () => {
    if (closedByUser || typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') return;
    if (ws && ws.readyState === WebSocket.OPEN && subscribed) {
      try {
        ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ keepalive
        onStatus?.('connected', activeBroker);
      } catch {
        reconnectAttempts = 0;
        openSocket(activeBroker);
      }
    } else if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      reconnectAttempts = 0;
      openSocket(activeBroker);
    }
  };

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleWakeSignal);
    window.addEventListener('online', handleWakeSignal);
    window.addEventListener('focus', handleWakeSignal);
  }

  openSocket(activeBroker);

  return {
    clientId,
    get broker() {
      return activeBroker;
    },
    send: <T>(type: string, payload: T, channelRole: 'host' | 'guest' = role) => {
      const env: RoomEnvelope<T> = {
        id: `${clientId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        senderId: clientId,
        type,
        payload,
        ts: Date.now(),
      };
      const raw = JSON.stringify(env);

      // Instant same-browser tab mirror
      try {
        bc?.postMessage(env);
      } catch {
        // ignore
      }

      if (ws?.readyState === WebSocket.OPEN && subscribed) {
        ws.send(buildMqttPublishPacket(`${baseTopic}/${channelRole}`, raw));
      } else {
        if (pendingQueue.length > 25) pendingQueue.shift();
        pendingQueue.push({ role: channelRole, raw });
      }
    },
    close: () => {
      closedByUser = true;
      cleanupTimers();
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleWakeSignal);
        window.removeEventListener('online', handleWakeSignal);
        window.removeEventListener('focus', handleWakeSignal);
      }
      try {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(new Uint8Array([0xe0, 0x00])); // DISCONNECT
        }
        ws?.close();
      } catch {
        // ignore
      }
      try {
        bc?.close();
      } catch {
        // ignore
      }
      onStatus?.('disconnected', activeBroker);
    },
  };
}
