/**
 * سيرفر الدفع والتحقق (البريد الإلكتروني المجاني + واتساب + SMS) لمنصة «من أول»
 * يقرأ الإعدادات تلقائياً وبشكل فوري (Live) من:
 *   1) .env داخل مجلد المشروع
 *   2) سطح المكتب: Desktop\اعدادات_من_اول.txt
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '..', '.env');
const desktopConfigPath = path.join(os.homedir(), 'Desktop', 'اعدادات_من_اول.txt');
const usersDbPath = path.resolve(__dirname, 'users-db.json');

function parseEnvFile(filePath) {
  const out = {};
  try {
    if (!fs.existsSync(filePath)) return out;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq > 0) {
        const k = trimmed.slice(0, eq).trim();
        const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
        if (v) out[k] = v;
      }
    }
  } catch {
    // ignore read errors
  }
  return out;
}

/**
 * Live config getter: merges process.env < project .env < Desktop\اعدادات_من_اول.txt
 * Saving either file takes effect IMMEDIATELY with zero server restart!
 */
function getConfig() {
  const projectEnv = parseEnvFile(envPath);
  const desktopEnv = parseEnvFile(desktopConfigPath);
  const pick = (key, fallback = '') =>
    desktopEnv[key] || projectEnv[key] || process.env[key] || fallback;

  return {
    PORT: Number(pick('PAYMENT_SERVER_PORT', '4001')),
    FRONTEND_URL: pick('FRONTEND_URL', 'http://localhost:5179'),
    MOYASAR_SECRET_KEY: pick('MOYASAR_SECRET_KEY'),
    SMTP_HOST: pick('SMTP_HOST', 'smtp.gmail.com'),
    SMTP_PORT: Number(pick('SMTP_PORT', '465')),
    SMTP_USER: pick('SMTP_USER'),
    SMTP_PASS: pick('SMTP_PASS'),
    RESEND_API_KEY: pick('RESEND_API_KEY'),
    BREVO_API_KEY: pick('BREVO_API_KEY'),
    EMAIL_FROM: pick('EMAIL_FROM'),
    WHATSAPP_ACCESS_TOKEN: pick('WHATSAPP_ACCESS_TOKEN'),
    WHATSAPP_PHONE_NUMBER_ID: pick('WHATSAPP_PHONE_NUMBER_ID'),
    WHATSAPP_TEMPLATE_NAME: pick('WHATSAPP_TEMPLATE_NAME'),
    TAQNYAT_BEARER_TOKEN: pick('TAQNYAT_BEARER_TOKEN'),
    TAQNYAT_SENDER: pick('TAQNYAT_SENDER', 'MinAwwal'),
    TWILIO_ACCOUNT_SID: pick('TWILIO_ACCOUNT_SID'),
    TWILIO_AUTH_TOKEN: pick('TWILIO_AUTH_TOKEN'),
    TWILIO_FROM_NUMBER: pick('TWILIO_FROM_NUMBER'),
  };
}

const SERVER_PACKAGES = {
  'pass-starter': { tierName: 'بطاقة البداية', credits: 3, priceSar: 12 },
  'pass-diwaniya': { tierName: 'بطاقة الديوانية', credits: 6, priceSar: 22 },
  'pass-weekend': { tierName: 'بطاقة الويكند', credits: 12, priceSar: 39 },
  'pass-family': { tierName: 'بطاقة العائلة', credits: 25, priceSar: 69 },
  'pass-streamer': { tierName: 'بطاقة البث والستريمر', credits: 45, priceSar: 115 },
  'pass-vip': { tierName: 'بطاقة القمّة VIP', credits: 75, priceSar: 169 },
};

function loadUsersDb() {
  try {
    if (fs.existsSync(usersDbPath)) {
      return JSON.parse(fs.readFileSync(usersDbPath, 'utf8'));
    }
  } catch {
    // ignore corrupted db
  }
  return {};
}

function saveUsersDb(db) {
  fs.writeFileSync(usersDbPath, JSON.stringify(db, null, 2), 'utf8');
}

const otpStore = new Map();
const verifiedPaymentIds = new Set();

function normalizeEmail(raw) {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) return '';
  return cleaned;
}

function normalizePhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('05')) return '+966' + digits.slice(1);
  if (digits.startsWith('5') && digits.length === 9) return '+966' + digits;
  return '+' + digits;
}

function buildOtpEmailHtml(code) {
  return `
    <div dir="rtl" style="font-family: Tahoma, Arial, sans-serif; background:#F7F4ED; padding:28px; color:#151B26;">
      <div style="max-width:480px; margin:0 auto; background:#FFFFFF; border:2px solid #151B26; border-radius:20px; padding:28px; box-shadow:6px 6px 0 #0D7C66;">
        <div style="display:inline-block; background:#C4EFE0; color:#0D7C66; font-weight:bold; font-size:13px; padding:6px 14px; border-radius:999px; border:1px solid #151B26;">
          منصة من أول · ساحة التحدّي
        </div>
        <h2 style="margin:18px 0 8px; font-size:22px; color:#151B26;">رمز التحقق لتسجيل الدخول</h2>
        <p style="margin:0 0 20px; font-size:14px; color:#475569; line-height:1.7;">
          أهلاً بك في منصة <strong>من أول</strong>! استخدم رمز التحقق التالي لإتمام تسجيل دخولك وحفظ جولاتك ورصيدك:
        </p>
        <div style="background:#E6F7F2; border:2px solid #151B26; border-radius:14px; padding:18px; text-align:center; margin-bottom:20px;">
          <span dir="ltr" style="font-family: monospace; font-size:34px; font-weight:900; letter-spacing:10px; color:#0D7C66;">
            ${code}
          </span>
        </div>
        <p style="margin:0; font-size:12px; color:#64748B;">
          صلاحية الرمز ٥ دقائق فقط. إذا لم تطلب تسجيل الدخول، يمكنك تجاهل هذه الرسالة بأمان.
        </p>
      </div>
    </div>
  `;
}

function getEmailProviderName(cfg) {
  if (cfg.SMTP_USER && cfg.SMTP_PASS) return cfg.SMTP_HOST.includes('gmail') ? 'gmail-smtp' : 'smtp';
  if (cfg.RESEND_API_KEY) return 'resend';
  if (cfg.BREVO_API_KEY) return 'brevo';
  return 'unconfigured';
}

async function sendRealEmail(cfg, toEmail, code) {
  const subject = `رمز التحقق في منصة «من أول»: ${code}`;
  const textBody = `رمز التحقق الخاص بك في منصة «من أول» هو: ${code} (صالح لمدة ٥ دقائق).`;
  const htmlBody = buildOtpEmailHtml(code);
  const fromAddr = cfg.EMAIL_FROM || cfg.SMTP_USER || 'Min Awwal <onboarding@resend.dev>';

  if (cfg.SMTP_USER && cfg.SMTP_PASS) {
    const cleanPass = cfg.SMTP_PASS.replace(/\s+/g, '');
    const transporter = nodemailer.createTransport({
      host: cfg.SMTP_HOST,
      port: cfg.SMTP_PORT,
      secure: cfg.SMTP_PORT === 465,
      auth: { user: cfg.SMTP_USER, pass: cleanPass },
    });
    await transporter.sendMail({
      from: fromAddr.includes('@') ? fromAddr : `من أول <${cfg.SMTP_USER}>`,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return { provider: cfg.SMTP_HOST.includes('gmail') ? 'gmail-smtp' : 'smtp', live: true };
  }

  if (cfg.RESEND_API_KEY) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.message || `Resend error (${resp.status})`);
    return { provider: 'resend', live: true };
  }

  if (cfg.BREVO_API_KEY) {
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': cfg.BREVO_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'من أول', email: fromAddr.replace(/.*<|>.*$/g, '') },
        to: [{ email: toEmail }],
        subject,
        textContent: textBody,
        htmlContent: htmlBody,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.message || `Brevo error (${resp.status})`);
    return { provider: 'brevo', live: true };
  }

  return { provider: 'local-dev', live: false };
}

async function sendRealWhatsApp(cfg, phoneE164, code) {
  if (!cfg.WHATSAPP_ACCESS_TOKEN || !cfg.WHATSAPP_PHONE_NUMBER_ID) {
    return { provider: 'local-dev', live: false };
  }
  const toDigits = phoneE164.replace(/^\+/, '');
  const payload = cfg.WHATSAPP_TEMPLATE_NAME
    ? {
        messaging_product: 'whatsapp',
        to: toDigits,
        type: 'template',
        template: {
          name: cfg.WHATSAPP_TEMPLATE_NAME,
          language: { code: 'ar' },
          components: [{ type: 'body', parameters: [{ type: 'text', text: code }] }],
        },
      }
    : {
        messaging_product: 'whatsapp',
        to: toDigits,
        type: 'text',
        text: { body: `رمز التحقق الخاص بك في منصة «من أول» هو: ${code} (صالح لمدة ٥ دقائق).` },
      };

  const resp = await fetch(
    `https://graph.facebook.com/v21.0/${cfg.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error?.message || `WhatsApp API error (${resp.status})`);
  return { provider: 'whatsapp-cloud', live: true };
}

async function sendRealSms(cfg, phoneE164, messageText) {
  if (cfg.TAQNYAT_BEARER_TOKEN) {
    const recipients = phoneE164.replace(/^\+/, '');
    const resp = await fetch('https://api.taqnyat.sa/v1/messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.TAQNYAT_BEARER_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        recipients: [recipients],
        body: messageText,
        sender: cfg.TAQNYAT_SENDER,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.message || `Taqnyat SMS error (${resp.status})`);
    return { provider: 'taqnyat', live: true };
  }

  if (cfg.TWILIO_ACCOUNT_SID && cfg.TWILIO_AUTH_TOKEN && cfg.TWILIO_FROM_NUMBER) {
    const basic = Buffer.from(`${cfg.TWILIO_ACCOUNT_SID}:${cfg.TWILIO_AUTH_TOKEN}`).toString('base64');
    const form = new URLSearchParams({
      To: phoneE164,
      From: cfg.TWILIO_FROM_NUMBER,
      Body: messageText,
    });
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${cfg.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.message || `Twilio SMS error (${resp.status})`);
    return { provider: 'twilio', live: true };
  }

  return { provider: 'local-dev', live: false };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const initialCfg = getConfig();

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const cfg = getConfig();
  const url = new URL(req.url || '/', `http://localhost:${cfg.PORT}`);

  if (req.method === 'GET' && url.pathname === '/api/auth/status') {
    const emailProvider = getEmailProviderName(cfg);
    const smsProvider = cfg.TAQNYAT_BEARER_TOKEN
      ? 'taqnyat'
      : cfg.TWILIO_ACCOUNT_SID && cfg.TWILIO_AUTH_TOKEN
      ? 'twilio'
      : 'unconfigured';
    return sendJson(res, 200, {
      ok: true,
      emailConfigured: emailProvider !== 'unconfigured',
      emailProvider,
      whatsappConfigured: Boolean(cfg.WHATSAPP_ACCESS_TOKEN && cfg.WHATSAPP_PHONE_NUMBER_ID),
      smsConfigured: smsProvider !== 'unconfigured',
      provider: smsProvider,
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/send-email-otp') {
    try {
      const body = await readBody(req);
      const email = normalizeEmail(body.email);
      if (!email) {
        return sendJson(res, 400, {
          ok: false,
          message: 'أدخل بريداً إلكترونياً صحيحاً (مثال: name@gmail.com).',
        });
      }

      const key = `email:${email}`;
      const existing = otpStore.get(key);
      const now = Date.now();
      if (existing && now - existing.lastSentAt < 25_000) {
        const waitSec = Math.ceil((25_000 - (now - existing.lastSentAt)) / 1000);
        return sendJson(res, 429, {
          ok: false,
          message: `انتظر ${waitSec} ثانية قبل طلب رمز تحقق جديد.`,
        });
      }

      const code = String(crypto.randomInt(100000, 999999));
      otpStore.set(key, {
        code,
        expiresAt: now + 5 * 60 * 1000,
        lastSentAt: now,
        attempts: 0,
      });

      const delivery = await sendRealEmail(cfg, email, code);
      if (delivery.live) {
        return sendJson(res, 200, {
          ok: true,
          liveEmail: true,
          provider: delivery.provider,
          email,
          message: `تم إرسال رمز التحقق إلى بريدك الإلكتروني ${email}`,
        });
      }

      console.log(`[EMAIL OTP DEV] ${email} -> ${code}`);
      return sendJson(res, 200, {
        ok: true,
        liveEmail: false,
        provider: 'local-dev',
        email,
        devCode: code,
        message:
          'سيرفر التحقق بالبريد شغّال! لتفعيل الإرسال المجاني الحقيقي لصناديق البريد، ضع بريدك في Gmail وكلمة مرور التطبيقات داخل ملف اعدادات_من_اول.txt على سطح المكتب.',
      });
    } catch (err) {
      const rawMsg = String(err?.message || '');
      const friendly =
        rawMsg.includes('535') || rawMsg.includes('BadCredentials')
          ? 'رفض Gmail بيانات الدخول: تأكد من وضع «كلمة مرور التطبيقات» من حساب Google (١٦ حرفاً) في SMTP_PASS وليس كلمة مرور الحساب أو مفتاح تقنيات.'
          : rawMsg || 'تعذر إرسال رمز التحقق للبريد الإلكتروني.';
      return sendJson(res, 500, {
        ok: false,
        message: friendly,
      });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/verify-email-otp') {
    try {
      const body = await readBody(req);
      const email = normalizeEmail(body.email);
      const code = String(body.code || '').trim();
      const name = String(body.name || '').trim();

      const key = `email:${email}`;
      const record = otpStore.get(key);
      if (!record) {
        return sendJson(res, 400, {
          ok: false,
          message: 'لا يوجد رمز تحقق نشط لهذا البريد — اطلب رمزاً جديداً.',
        });
      }
      if (Date.now() > record.expiresAt) {
        otpStore.delete(key);
        return sendJson(res, 400, {
          ok: false,
          message: 'انتهت صلاحية رمز التحقق — اطلب رمزاً جديداً.',
        });
      }
      record.attempts += 1;
      if (record.attempts > 5) {
        otpStore.delete(key);
        return sendJson(res, 429, {
          ok: false,
          message: 'تم تجاوز عدد المحاولات المسموحة — اطلب رمزاً جديداً.',
        });
      }
      if (record.code !== code) {
        return sendJson(res, 400, {
          ok: false,
          message: 'رمز التحقق غير صحيح — تأكد من الأرقام الـ ٦.',
        });
      }

      otpStore.delete(key);
      const db = loadUsersDb();
      const isNew = !db[email];
      const existingUser = db[email] || {
        email,
        phone: '',
        name: name || email.split('@')[0] || 'لاعب من أول',
        credits: 15,
        createdAt: new Date().toISOString(),
      };
      if (name) existingUser.name = name;
      existingUser.lastLoginAt = new Date().toISOString();
      db[email] = existingUser;
      saveUsersDb(db);

      return sendJson(res, 200, {
        ok: true,
        isNew,
        user: existingUser,
        message: isNew
          ? 'تم توثيق بريدك الإلكتروني بنجاح وإضافة ١٥ جولة ترحيبية!'
          : `أهلاً بعودتك ${existingUser.name}!`,
      });
    } catch {
      return sendJson(res, 400, { ok: false, message: 'طلب تحقق غير صالح.' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/send-otp') {
    try {
      const body = await readBody(req);
      const phone = normalizePhone(body.phone);
      const channel = body.channel === 'whatsapp' ? 'whatsapp' : 'sms';
      if (!phone || phone.length < 10) {
        return sendJson(res, 400, {
          ok: false,
          message: 'رقم الجوال غير صحيح — أدخل رقماً سعودياً أو خليجياً صحيحاً.',
        });
      }

      const key = `phone:${phone}`;
      const existing = otpStore.get(key);
      const now = Date.now();
      if (existing && now - existing.lastSentAt < 25_000) {
        const waitSec = Math.ceil((25_000 - (now - existing.lastSentAt)) / 1000);
        return sendJson(res, 429, {
          ok: false,
          message: `انتظر ${waitSec} ثانية قبل طلب رمز تحقق جديد.`,
        });
      }

      const code = String(crypto.randomInt(100000, 999999));
      otpStore.set(key, {
        code,
        expiresAt: now + 5 * 60 * 1000,
        lastSentAt: now,
        attempts: 0,
      });

      const smsText = `رمز التحقق الخاص بك في منصة «من أول» هو: ${code} (صالح لمدة ٥ دقائق).`;
      const delivery =
        channel === 'whatsapp'
          ? await sendRealWhatsApp(cfg, phone, code)
          : await sendRealSms(cfg, phone, smsText);

      if (delivery.live) {
        return sendJson(res, 200, {
          ok: true,
          liveSms: true,
          channel,
          provider: delivery.provider,
          phone,
          message:
            channel === 'whatsapp'
              ? `تم إرسال رمز التحقق عبر واتساب إلى ${phone}`
              : `تم إرسال رمز التحقق برسالة نصية SMS إلى ${phone}`,
        });
      }

      console.log(`[${channel.toUpperCase()} OTP DEV] ${phone} -> ${code}`);
      return sendJson(res, 200, {
        ok: true,
        liveSms: false,
        channel,
        provider: 'local-dev',
        phone,
        devCode: code,
        message: 'سيرفر التحقق شغّال محلياً — للبريد المجاني ١٠٠٪ استخدم خيار البريد الإلكتروني.',
      });
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        message: err?.message || 'تعذر إرسال رمز التحقق.',
      });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/verify-otp') {
    try {
      const body = await readBody(req);
      const phone = normalizePhone(body.phone);
      const code = String(body.code || '').trim();
      const name = String(body.name || '').trim();

      const key = `phone:${phone}`;
      const record = otpStore.get(key);
      if (!record) {
        return sendJson(res, 400, {
          ok: false,
          message: 'لا يوجد رمز تحقق نشط لهذا الرقم — اطلب رمزاً جديداً.',
        });
      }
      if (Date.now() > record.expiresAt) {
        otpStore.delete(key);
        return sendJson(res, 400, {
          ok: false,
          message: 'انتهت صلاحية رمز التحقق — اطلب رمزاً جديداً.',
        });
      }
      record.attempts += 1;
      if (record.attempts > 5) {
        otpStore.delete(key);
        return sendJson(res, 429, {
          ok: false,
          message: 'تم تجاوز عدد المحاولات المسموحة — اطلب رمزاً جديداً.',
        });
      }
      if (record.code !== code) {
        return sendJson(res, 400, {
          ok: false,
          message: 'رمز التحقق غير صحيح — تأكد من الأرقام الـ ٦.',
        });
      }

      otpStore.delete(key);
      const db = loadUsersDb();
      const isNew = !db[phone];
      const existingUser = db[phone] || {
        phone,
        email: '',
        name: name || 'لاعب من أول',
        credits: 15,
        createdAt: new Date().toISOString(),
      };
      if (name) existingUser.name = name;
      existingUser.lastLoginAt = new Date().toISOString();
      db[phone] = existingUser;
      saveUsersDb(db);

      return sendJson(res, 200, {
        ok: true,
        isNew,
        user: existingUser,
        message: isNew
          ? 'تم توثيق رقم جوالك بنجاح وإضافة ١٥ جولة ترحيبية!'
          : `أهلاً بعودتك ${existingUser.name}!`,
      });
    } catch {
      return sendJson(res, 400, { ok: false, message: 'طلب تحقق غير صالح.' });
    }
  }

  // ==================== PAYMENT GATEWAY ENDPOINTS ====================
  if (req.method === 'GET' && url.pathname === '/api/payments/status') {
    return sendJson(res, 200, {
      ok: true,
      gateway: 'moyasar',
      configured: Boolean(cfg.MOYASAR_SECRET_KEY),
      mode: cfg.MOYASAR_SECRET_KEY.startsWith('sk_live_')
        ? 'live'
        : cfg.MOYASAR_SECRET_KEY.startsWith('sk_test_')
        ? 'test'
        : 'unconfigured',
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/payments/create') {
    try {
      const body = await readBody(req);
      const pkg = SERVER_PACKAGES[body.packageId];
      if (!pkg) {
        return sendJson(res, 400, { error: 'INVALID_PACKAGE', message: 'الباقة المختارة غير صحيحة.' });
      }

      if (!cfg.MOYASAR_SECRET_KEY) {
        return sendJson(res, 503, {
          error: 'GATEWAY_NOT_CONFIGURED',
          message:
            'بوابة الدفع الحقيقية غير مربوطة بمفتاح التاجر بعد. أضف MOYASAR_SECRET_KEY في ملف اعدادات_من_اول.txt على سطح المكتب لتفعيل الدفع الفعلي.',
        });
      }

      const authHeader = 'Basic ' + Buffer.from(`${cfg.MOYASAR_SECRET_KEY}:`).toString('base64');
      const callbackUrl = `${cfg.FRONTEND_URL}/topup?verifyPackage=${encodeURIComponent(body.packageId)}`;

      const moyasarResp = await fetch('https://api.moyasar.com/v1/invoices', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: pkg.priceSar * 100,
          currency: 'SAR',
          description: `منصة من أول — ${pkg.tierName} (${pkg.credits} جولة)`,
          callback_url: callbackUrl,
          metadata: {
            packageId: body.packageId,
            credits: String(pkg.credits),
            userPhone: String(body.userPhone || 'guest'),
          },
        }),
      });

      const data = await moyasarResp.json();
      if (!moyasarResp.ok || !data.url) {
        return sendJson(res, 502, {
          error: 'GATEWAY_REJECTED',
          message: data.message || 'تعذّر إنشاء فاتورة الدفع لدى البوابة.',
        });
      }

      return sendJson(res, 200, {
        invoiceId: data.id,
        checkoutUrl: data.url,
        amountSar: pkg.priceSar,
        credits: pkg.credits,
      });
    } catch {
      return sendJson(res, 500, { error: 'SERVER_ERROR', message: 'حدث خطأ أثناء تجهيز الدفع.' });
    }
  }

  if (req.method === 'GET' && url.pathname.startsWith('/api/payments/verify/')) {
    const paymentId = url.pathname.replace('/api/payments/verify/', '').trim();
    const pkgId = url.searchParams.get('packageId') || '';
    const pkg = SERVER_PACKAGES[pkgId];

    if (!cfg.MOYASAR_SECRET_KEY) {
      return sendJson(res, 503, { verified: false, message: 'بوابة الدفع غير مهيّأة على السيرفر.' });
    }
    if (!paymentId || !pkg) {
      return sendJson(res, 400, { verified: false, message: 'بيانات التحقق غير مكتملة.' });
    }
    if (verifiedPaymentIds.has(paymentId)) {
      return sendJson(res, 409, { verified: false, message: 'تم صرف هذه الفاتورة مسبقاً.' });
    }

    try {
      const authHeader = 'Basic ' + Buffer.from(`${cfg.MOYASAR_SECRET_KEY}:`).toString('base64');
      const r = await fetch(`https://api.moyasar.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: authHeader },
      });
      const payment = await r.json();
      const expectedHalalas = pkg.priceSar * 100;

      if (
        r.ok &&
        payment.status === 'paid' &&
        payment.currency === 'SAR' &&
        Number(payment.amount) === expectedHalalas
      ) {
        verifiedPaymentIds.add(paymentId);
        return sendJson(res, 200, {
          verified: true,
          paymentId: payment.id,
          credits: pkg.credits,
          tierName: pkg.tierName,
          priceSar: pkg.priceSar,
        });
      }

      return sendJson(res, 402, {
        verified: false,
        status: payment.status || 'failed',
        message: 'لم يتم تأكيد الدفع من البنك — لم تُضف أي جولات.',
      });
    } catch {
      return sendJson(res, 500, { verified: false, message: 'تعذر الاتصال ببوابة الدفع للتحقق.' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/payments/webhook') {
    try {
      const event = await readBody(req);
      console.log('[Webhook]', event?.type, event?.data?.id, event?.data?.status);
      return sendJson(res, 200, { received: true });
    } catch {
      return sendJson(res, 400, { error: 'INVALID_WEBHOOK' });
    }
  }

  // Kick.com API Proxy Helpers
  if (req.method === 'GET' && url.pathname.startsWith('/api/kick/channel/')) {
    const slug = url.pathname.replace('/api/kick/channel/', '').trim();
    try {
      const resp = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      });
      const data = await resp.json();
      return sendJson(res, resp.status, data);
    } catch (err) {
      return sendJson(res, 500, { error: 'KICK_PROXY_FAILED', message: err.message });
    }
  }

  if (req.method === 'POST' && url.pathname.startsWith('/api/kick/connection/')) {
    const channelId = url.pathname.replace('/api/kick/connection/', '').trim();
    try {
      const resp = await fetch(`https://web.kick.com/api/v1/realtime/channels/${encodeURIComponent(channelId)}/chat/connection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
        body: JSON.stringify({
          client: { id: `min-awwal-${Date.now()}`, type: 'web' },
          capabilities: { accepted_providers: [{ provider: 'pusher' }] },
        }),
      });
      const data = await resp.json();
      return sendJson(res, resp.status, data);
    } catch (err) {
      return sendJson(res, 500, { error: 'KICK_CONNECTION_FAILED', message: err.message });
    }
  }

  sendJson(res, 404, { error: 'NOT_FOUND' });
});

server.listen(initialCfg.PORT, () => {
  const emailProv = getEmailProviderName(initialCfg);
  console.log(`✅ Min Awwal Live Auth (Email + WhatsApp + SMS OTP) & Payment Server running on http://localhost:${initialCfg.PORT}`);
  console.log(`   - Auto-reads Desktop config live: ${desktopConfigPath}`);
  console.log(`   - Email OTP (FREE): ${emailProv !== 'unconfigured' ? emailProv.toUpperCase() + ' LIVE' : 'LOCAL DEV MODE'}`);
});
