import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { verifyTotpSession } from '../domain/totp.ts';
import { AllowanceRepository } from '../repositories/allowanceRepository.ts';
import { getFirebaseConfig } from '../repositories/firestoreRestClient.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  name: string;
  idToken: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

function getAdminAuth() {
  const cfg = getFirebaseConfig();
  const app = getApps().length ? getApp() : initializeApp({ projectId: cfg.projectId });
  return getAuth(app);
}

export async function requireStudentAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token' });
    return;
  }

  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Empty ID token' });
    return;
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) {
      res.status(403).json({ error: 'Verified email address is required' });
      return;
    }
    req.authUser = {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : '',
      idToken,
    };
    next();
  } catch (err) {
    console.error('[AuthMiddleware] Token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired Firebase ID token' });
  }
}

export function createRequireTotpVerified(repo: AllowanceRepository) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const rawSession = req.headers['x-totp-session'];
      const sessionToken = typeof rawSession === 'string' ? rawSession.trim() : undefined;
      if (sessionToken && verifyTotpSession(sessionToken, authUser.uid)) {
        next();
        return;
      }

      const config = await repo.getAuthenticator(authUser.uid, authUser.idToken);
      if (config && config.enabled) {
        res.status(403).json({
          error: 'Authenticator verification required',
          code: 'TOTP_REQUIRED',
        });
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function requireAdminAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  await requireStudentAuth(req, res, () => {
    const adminEmail = (process.env.ADMIN_EMAIL || 'edgarllena58@gmail.com').trim().toLowerCase();
    if (!req.authUser || req.authUser.email.trim().toLowerCase() !== adminEmail) {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    next();
  });
}

export function requireCronSecret(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    res.status(503).json({ error: 'CRON_SECRET is not configured on the server' });
    return;
  }

  const headerVal =
    (typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'] : '') ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length).trim()
      : '');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(headerVal, 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    res.status(403).json({ error: 'Invalid cron secret' });
    return;
  }
  next();
}
