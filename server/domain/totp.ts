import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const EPHEMERAL_SESSION_KEY = crypto.randomBytes(32);
const DEFAULT_TOTP_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function getSessionSecret(): Buffer | string {
  const configured = process.env.TOTP_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  return EPHEMERAL_SESSION_KEY;
}

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function decodeBase32(input: string): Buffer {
  const cleaned = input.trim().toUpperCase().replace(/[\s-]+/g, '').replace(/=+$/g, '');
  if (!cleaned) {
    throw new Error('Base32 secret cannot be empty');
  }

  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character: ${ch}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(out);
}

export function generateBase32Secret(byteLength = 20): string {
  return encodeBase32(crypto.randomBytes(byteLength));
}

export function buildOtpAuthUri(
  secretBase32: string,
  accountLabel: string,
  issuer = 'Allowance Tracker'
): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountLabel)}`;
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function computeTotp(
  secretBase32: string,
  epochSeconds = Math.floor(Date.now() / 1000),
  stepSeconds = 30,
  digits = 6
): string {
  const key = decodeBase32(secretBase32);
  const counter = BigInt(Math.floor(epochSeconds / stepSeconds));
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(counter, 0);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, '0');
}

export function verifyTotp(
  secretBase32: string,
  rawCode: string,
  options: { epochSeconds?: number; window?: number; stepSeconds?: number } = {}
): boolean {
  const normalized = rawCode.replace(/[\s-]+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return false;
  }

  const nowSec = options.epochSeconds ?? Math.floor(Date.now() / 1000);
  const window = options.window ?? 1;
  const stepSeconds = options.stepSeconds ?? 30;
  const providedBuf = Buffer.from(normalized, 'utf8');

  let matched = false;
  for (let delta = -window; delta <= window; delta += 1) {
    const candidate = computeTotp(secretBase32, nowSec + delta * stepSeconds, stepSeconds, 6);
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (
      candidateBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, providedBuf)
    ) {
      matched = true;
    }
  }
  return matched;
}

export function signTotpSession(
  uid: string,
  ttlMs = DEFAULT_TOTP_SESSION_TTL_MS,
  nowMs = Date.now()
): string {
  const payload = {
    uid,
    iat: nowMs,
    exp: nowMs + ttlMs,
    jti: crypto.randomBytes(8).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

export function verifyTotpSession(
  token: string | undefined,
  expectedUid: string,
  nowMs = Date.now()
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const expectedSigB64 = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: unknown;
      exp?: unknown;
    };
    return (
      parsed.uid === expectedUid &&
      typeof parsed.exp === 'number' &&
      Number.isFinite(parsed.exp) &&
      parsed.exp > nowMs
    );
  } catch {
    return false;
  }
}
