import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOtpAuthUri,
  computeTotp,
  decodeBase32,
  encodeBase32,
  generateBase32Secret,
  signTotpSession,
  verifyTotp,
  verifyTotpSession,
} from '../server/domain/totp.ts';

test('Base32 encode/decode roundtrips arbitrary secret bytes', () => {
  const sample = Buffer.from('12345678901234567890', 'ascii');
  const encoded = encodeBase32(sample);
  assert.equal(encoded, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.deepEqual(decodeBase32(encoded), sample);
});

test('computeTotp matches RFC 6238 SHA1 test vector at T=59', () => {
  // RFC 6238 Appendix B test vector for SHA1 with secret "12345678901234567890" at epoch 59 -> 94287082 (8 digits) -> last 6 digits 287082
  const secretBase32 = encodeBase32(Buffer.from('12345678901234567890', 'ascii'));
  const code = computeTotp(secretBase32, 59, 30, 6);
  assert.equal(code, '287082');
});

test('verifyTotp accepts current and adjacent 30s window and rejects wrong codes', () => {
  const secret = generateBase32Secret();
  assert.match(secret, /^[A-Z2-7]{32}$/);

  const nowSec = 1_750_000_000;
  const currentCode = computeTotp(secret, nowSec);
  const prevStepCode = computeTotp(secret, nowSec - 30);
  const staleCode = computeTotp(secret, nowSec - 120);

  assert.equal(verifyTotp(secret, currentCode, { epochSeconds: nowSec }), true);
  assert.equal(verifyTotp(secret, `${currentCode.slice(0, 3)} ${currentCode.slice(3)}`, { epochSeconds: nowSec }), true);
  assert.equal(verifyTotp(secret, prevStepCode, { epochSeconds: nowSec }), true);
  assert.equal(verifyTotp(secret, staleCode, { epochSeconds: nowSec }), false);
  assert.equal(verifyTotp(secret, 'abcdef', { epochSeconds: nowSec }), false);
});

test('buildOtpAuthUri encodes issuer and account label cleanly', () => {
  const uri = buildOtpAuthUri('JBSWY3DPEHPK3PXP', 'student@sorsu.edu.ph');
  assert.ok(uri.startsWith('otpauth://totp/Allowance%20Tracker:student%40sorsu.edu.ph?'));
  assert.ok(uri.includes('secret=JBSWY3DPEHPK3PXP'));
  assert.ok(uri.includes('issuer=Allowance+Tracker'));
});

test('signTotpSession and verifyTotpSession validate UID, signature, and expiration', () => {
  const now = 1_750_000_000_000;
  const token = signTotpSession('uid_123', 60_000, now);

  assert.equal(verifyTotpSession(token, 'uid_123', now + 10_000), true);
  assert.equal(verifyTotpSession(token, 'uid_other', now + 10_000), false);
  assert.equal(verifyTotpSession(token, 'uid_123', now + 120_000), false);
  assert.equal(verifyTotpSession(`${token}tampered`, 'uid_123', now + 10_000), false);
  assert.equal(verifyTotpSession(undefined, 'uid_123', now + 10_000), false);
});
