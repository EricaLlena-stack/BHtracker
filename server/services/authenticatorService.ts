import QRCode from 'qrcode';
import type { TotpSetupPayload, TotpStatusPayload } from '../../src/types/domain.ts';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  signTotpSession,
  verifyTotp,
  verifyTotpSession,
} from '../domain/totp.ts';
import { ValidationError } from '../domain/validation.ts';
import { AllowanceRepository } from '../repositories/allowanceRepository.ts';

export class AuthenticatorService {
  private repo: AllowanceRepository;

  constructor(repo: AllowanceRepository) {
    this.repo = repo;
  }

  async getStatus(
    uid: string,
    totpSessionToken: string | undefined,
    idToken: string
  ): Promise<TotpStatusPayload> {
    const config = await this.repo.getAuthenticator(uid, idToken);
    if (!config || !config.enabled) {
      return { enabled: false, verified: true };
    }
    const verified = verifyTotpSession(totpSessionToken, uid);
    return { enabled: true, verified };
  }

  async beginSetup(uid: string, email: string, idToken: string): Promise<TotpSetupPayload> {
    const existing = await this.repo.getAuthenticator(uid, idToken);
    if (existing && existing.enabled) {
      throw new ValidationError(
        'Authenticator app is already active. Disable it with a 6-digit code before setting up a new key.',
        409
      );
    }

    const secretBase32 = generateBase32Secret(20);
    if (!existing) {
      await this.repo.createAuthenticator(
        uid,
        {
          studentId: uid,
          secretBase32,
          enabled: false,
        },
        idToken
      );
    } else {
      await this.repo.updateAuthenticator(
        uid,
        {
          secretBase32,
          enabled: false,
        },
        idToken
      );
    }

    const otpauthUri = buildOtpAuthUri(secretBase32, email, 'Allowance Tracker');
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
      width: 220,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });

    return {
      secretBase32,
      otpauthUri,
      qrDataUrl,
    };
  }

  async confirmEnable(
    uid: string,
    code: string,
    idToken: string
  ): Promise<{ enabled: true; totpSessionToken: string }> {
    const config = await this.repo.getAuthenticator(uid, idToken);
    if (!config) {
      throw new ValidationError('Generate a setup QR code first before verifying', 400);
    }
    if (config.enabled) {
      throw new ValidationError('Authenticator app is already enabled', 409);
    }
    if (!verifyTotp(config.secretBase32, code)) {
      throw new ValidationError('Invalid 6-digit authenticator code. Check your phone clock and try again.', 400);
    }

    await this.repo.updateAuthenticator(
      uid,
      {
        enabled: true,
        verifiedAt: new Date().toISOString(),
      },
      idToken
    );

    return {
      enabled: true,
      totpSessionToken: signTotpSession(uid),
    };
  }

  async verifyLoginCode(
    uid: string,
    code: string,
    idToken: string
  ): Promise<{ verified: true; totpSessionToken: string }> {
    const config = await this.repo.getAuthenticator(uid, idToken);
    if (!config || !config.enabled) {
      return { verified: true, totpSessionToken: signTotpSession(uid) };
    }
    if (!verifyTotp(config.secretBase32, code)) {
      throw new ValidationError('Invalid 6-digit authenticator code. Try the latest code in your app.', 401);
    }
    return {
      verified: true,
      totpSessionToken: signTotpSession(uid),
    };
  }

  async disable(uid: string, code: string, idToken: string): Promise<{ enabled: false }> {
    const config = await this.repo.getAuthenticator(uid, idToken);
    if (!config || !config.enabled) {
      if (config) {
        await this.repo.deleteAuthenticator(uid, idToken);
      }
      return { enabled: false };
    }
    if (!verifyTotp(config.secretBase32, code)) {
      throw new ValidationError('Enter a valid 6-digit code from your authenticator app to disable 2FA.', 401);
    }
    await this.repo.deleteAuthenticator(uid, idToken);
    return { enabled: false };
  }
}
