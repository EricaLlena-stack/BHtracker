import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  assertValidAmountCentavos,
  assertValidBoolean,
  assertValidCategory,
  assertValidDate,
  assertValidDetailLevel,
  assertValidId,
  assertValidMobile,
  assertValidName,
  assertValidNote,
  assertValidThresholdDays,
  assertValidTotpCode,
  ValidationError,
} from '../domain/validation.ts';
import { createRequireTotpVerified, requireStudentAuth } from '../middleware/authMiddleware.ts';
import { AllowanceService } from '../services/allowanceService.ts';
import { AuthenticatorService } from '../services/authenticatorService.ts';
import { NudgeService } from '../services/nudgeService.ts';
import { ParentService } from '../services/parentService.ts';
import { PilotMetricsService } from '../services/pilotMetricsService.ts';
import { AllowanceRepository } from '../repositories/allowanceRepository.ts';

function getOriginUrl(req: Request): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    return appUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function createStudentRouter(deps: {
  repo: AllowanceRepository;
  allowanceService: AllowanceService;
  authenticatorService: AuthenticatorService;
  nudgeService: NudgeService;
  parentService: ParentService;
  pilotMetricsService: PilotMetricsService;
}): Router {
  const router = Router();
  const {
    repo,
    allowanceService,
    authenticatorService,
    nudgeService,
    parentService,
    pilotMetricsService,
  } = deps;

  router.use(requireStudentAuth);

  // Authenticator App 2FA endpoints (accessible before completing the TOTP login challenge)
  router.get('/auth/totp/status', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const rawSession = req.headers['x-totp-session'];
      const sessionToken = typeof rawSession === 'string' ? rawSession.trim() : undefined;
      const status = await authenticatorService.getStatus(uid, sessionToken, idToken);
      res.json(status);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/totp/setup', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const payload = await authenticatorService.beginSetup(uid, email, idToken);
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/totp/enable', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const code = assertValidTotpCode(req.body?.code);
      const result = await authenticatorService.confirmEnable(uid, code, idToken);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/totp/verify', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const code = assertValidTotpCode(req.body?.code);
      const result = await authenticatorService.verifyLoginCode(uid, code, idToken);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/totp/disable', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const code = assertValidTotpCode(req.body?.code);
      const result = await authenticatorService.disable(uid, code, idToken);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Require verified Authenticator 2FA for all student data endpoints when enabled
  router.use(createRequireTotpVerified(repo));

  // Profile & Dashboard
  router.get('/me', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const dashboard = await allowanceService.getDashboard(uid, email, idToken);
      res.json(dashboard);
    } catch (err) {
      next(err);
    }
  });

  router.put('/me/profile', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const name = assertValidName(req.body?.name, 'Name', 100);
      const mobileNumber = assertValidMobile(req.body?.mobileNumber);
      const student = await allowanceService.saveProfile(uid, email, name, mobileNumber, idToken);
      res.json({ student });
    } catch (err) {
      next(err);
    }
  });

  router.get('/dashboard', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const dashboard = await allowanceService.getDashboard(uid, email, idToken);
      res.json(dashboard);
    } catch (err) {
      next(err);
    }
  });

  // Allowance Periods
  router.get('/periods', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const dashboard = await allowanceService.getDashboard(uid, email, idToken);
      res.json({
        activePeriod: dashboard.activePeriod,
        pastPeriods: dashboard.pastPeriods,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/periods', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const startingAmountCentavos = assertValidAmountCentavos(Number(req.body?.amountPesos));
      const nextPadalaDate = assertValidDate(req.body?.nextPadalaDate, 'nextPadalaDate');
      const period = await allowanceService.createAllowancePeriod({
        uid,
        startingAmountCentavos,
        nextPadalaDate,
        idToken,
      });
      res.status(201).json({ period });
    } catch (err) {
      next(err);
    }
  });

  // Expenses
  router.post('/expenses', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const amountCentavos = assertValidAmountCentavos(Number(req.body?.amountPesos));
      const category = assertValidCategory(req.body?.category);
      const note = assertValidNote(req.body?.note);
      const isBiglaangGastos = assertValidBoolean(req.body?.isBiglaangGastos, false);
      const expenseDate = req.body?.expenseDate
        ? assertValidDate(req.body.expenseDate, 'expenseDate')
        : undefined;

      const result = await allowanceService.addExpense({
        uid,
        amountCentavos,
        category,
        note,
        isBiglaangGastos,
        expenseDate,
        idToken,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/expenses/:expenseId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const expenseId = assertValidId(req.params.expenseId, 'expenseId');
      const amountCentavos = assertValidAmountCentavos(Number(req.body?.amountPesos));
      const category = assertValidCategory(req.body?.category);
      const note = assertValidNote(req.body?.note);
      const isBiglaangGastos = assertValidBoolean(req.body?.isBiglaangGastos, false);
      const expenseDate = assertValidDate(req.body?.expenseDate, 'expenseDate');

      const result = await allowanceService.updateExpense({
        uid,
        expenseId,
        amountCentavos,
        category,
        note,
        isBiglaangGastos,
        expenseDate,
        idToken,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/expenses/:expenseId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const expenseId = assertValidId(req.params.expenseId, 'expenseId');
      await allowanceService.deleteExpense(uid, expenseId, idToken);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // Nudges & Test Outbox
  router.get('/nudges', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const [setting, outbox] = await Promise.all([
        nudgeService.getOrCreateSetting(uid, idToken),
        nudgeService.listOutbox(uid, idToken),
      ]);
      res.json({ setting, outbox });
    } catch (err) {
      next(err);
    }
  });

  router.put('/nudges', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const thresholdDays = assertValidThresholdDays(Number(req.body?.thresholdDays));
      const smsEnabled = assertValidBoolean(req.body?.smsEnabled, true);
      const weekendReminderEnabled = assertValidBoolean(req.body?.weekendReminderEnabled, true);

      const student = await repo.getStudent(uid, idToken);
      const setting = await nudgeService.updateSetting(
        uid,
        { thresholdDays, smsEnabled, weekendReminderEnabled },
        idToken,
        student?.mobileNumber
      );

      // Recompute active period against updated threshold & sync pilot metric
      const [expenses, links, summaries] = await Promise.all([
        repo.listExpensesByStudent(uid, idToken),
        repo.listParentLinks(uid, idToken),
        repo.listWeeklySummaries(uid, idToken),
      ]);
      await pilotMetricsService.syncForStudent({
        uid,
        expenses,
        nudgeSetting: setting,
        parentLink: links[0] ?? null,
        summariesCount: summaries.length,
        hasCustomNudge: true,
        idToken,
      });

      res.json({ setting });
    } catch (err) {
      next(err);
    }
  });

  router.post('/nudges/test-weekend', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, idToken } = req.authUser!;
      const student = await repo.getStudent(uid, idToken);
      if (!student) throw new ValidationError('Complete your student profile first', 400);
      const setting = await nudgeService.getOrCreateSetting(uid, idToken);
      const result = await nudgeService.sendWeekendReminderForStudent(student, setting, idToken, true);
      const outbox = await nudgeService.listOutbox(uid, idToken);
      res.json({ result, outbox });
    } catch (err) {
      next(err);
    }
  });

  // Parent Consent & Summary
  router.get('/parent-consent', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const dashboard = await allowanceService.getDashboard(uid, email, idToken);
      if (!dashboard.student) {
        throw new ValidationError('Complete your student profile first', 400);
      }
      const expenses = await repo.listExpensesByStudent(uid, idToken);
      const payload = await parentService.getConsentState({
        student: dashboard.student,
        activePeriod: dashboard.activePeriod,
        expenses,
        idToken,
        originUrl: getOriginUrl(req),
      });
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  router.post('/parent-consent/invite', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const parentName = assertValidName(req.body?.parentName, 'Parent/Guardian name', 100);
      const relationship = assertValidName(req.body?.relationship, 'Relationship', 40);
      const detailLevel = req.body?.detailLevel
        ? assertValidDetailLevel(req.body.detailLevel)
        : 'TotalsOnly';
      const grantImmediately = assertValidBoolean(req.body?.grantImmediately, true);

      const dashboard = await allowanceService.getDashboard(uid, email, idToken);
      if (!dashboard.student) {
        throw new ValidationError('Complete your student profile first', 400);
      }
      const expenses = await repo.listExpensesByStudent(uid, idToken);
      const payload = await parentService.createOrRotateInvite({
        student: dashboard.student,
        parentName,
        relationship,
        detailLevel,
        grantImmediately,
        activePeriod: dashboard.activePeriod,
        expenses,
        idToken,
        originUrl: getOriginUrl(req),
      });

      await pilotMetricsService.syncForStudent({
        uid,
        expenses,
        nudgeSetting: dashboard.nudgeSetting,
        parentLink: payload.link,
        summariesCount: 0,
        idToken,
      });

      res.status(201).json(payload);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/parent-consent', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const detailLevel = req.body?.detailLevel
        ? assertValidDetailLevel(req.body.detailLevel)
        : undefined;
      const consentStatus =
        req.body?.consentStatus === 'Granted' || req.body?.consentStatus === 'Pending'
          ? req.body.consentStatus
          : undefined;

      const dashboard = await allowanceService.getDashboard(uid, email, idToken);
      if (!dashboard.student) {
        throw new ValidationError('Complete your student profile first', 400);
      }
      const expenses = await repo.listExpensesByStudent(uid, idToken);
      const payload = await parentService.updateConsent({
        student: dashboard.student,
        detailLevel,
        consentStatus,
        activePeriod: dashboard.activePeriod,
        expenses,
        idToken,
        originUrl: getOriginUrl(req),
      });

      await pilotMetricsService.syncForStudent({
        uid,
        expenses,
        nudgeSetting: dashboard.nudgeSetting,
        parentLink: payload.link,
        summariesCount: payload.weeklySummary ? 1 : 0,
        idToken,
      });

      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  router.post('/parent-consent/revoke', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, idToken } = req.authUser!;
      const dashboard = await allowanceService.getDashboard(uid, email, idToken);
      if (!dashboard.student) {
        throw new ValidationError('Complete your student profile first', 400);
      }
      await parentService.revokeConsent(dashboard.student, idToken);
      const expenses = await repo.listExpensesByStudent(uid, idToken);
      const links = await repo.listParentLinks(uid, idToken);
      await pilotMetricsService.syncForStudent({
        uid,
        expenses,
        nudgeSetting: dashboard.nudgeSetting,
        parentLink: links[0] ?? null,
        summariesCount: 0,
        idToken,
      });
      res.json({ revoked: true });
    } catch (err) {
      next(err);
    }
  });

  // Demo sample data (explicit action)
  router.post('/demo/seed', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { uid, email, name, idToken } = req.authUser!;
      await allowanceService.seedSampleData(uid, email, name, idToken);
      const dashboard = await allowanceService.getDashboard(uid, email, idToken);
      res.status(201).json(dashboard);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
