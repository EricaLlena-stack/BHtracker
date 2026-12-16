import 'dotenv/config';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ShareLinkMessengerAdapter } from './server/adapters/messengerPort.ts';
import { PhilippineSMSAdapter } from './server/adapters/smsPort.ts';
import { ValidationError } from './server/domain/validation.ts';
import { AllowanceRepository } from './server/repositories/allowanceRepository.ts';
import { FirestoreRestError } from './server/repositories/firestoreRestClient.ts';
import { createAdminRouter } from './server/routes/adminRoutes.ts';
import { createJobRouter } from './server/routes/jobRoutes.ts';
import { createParentRouter } from './server/routes/parentRoutes.ts';
import { createStudentRouter } from './server/routes/studentRoutes.ts';
import { AllowanceService } from './server/services/allowanceService.ts';
import { AuthenticatorService } from './server/services/authenticatorService.ts';
import { NudgeService } from './server/services/nudgeService.ts';
import { ParentService } from './server/services/parentService.ts';
import { PilotMetricsService } from './server/services/pilotMetricsService.ts';
import { SchedulerService } from './server/services/schedulerService.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  const repo = new AllowanceRepository();
  const smsPort = new PhilippineSMSAdapter(async (entry, idToken) => {
    if (!idToken) {
      // Scheduled jobs log to server console when no student token is present
      console.log(`[SMSPort Outbox] (${entry.type}) -> ${entry.recipientMobile}: ${entry.message}`);
      return;
    }
    await repo.createSmsOutbox(entry, idToken);
  });
  const messengerPort = new ShareLinkMessengerAdapter();

  const nudgeService = new NudgeService(repo, smsPort);
  const parentService = new ParentService(repo, messengerPort);
  const pilotMetricsService = new PilotMetricsService(repo);
  const authenticatorService = new AuthenticatorService(repo);
  const allowanceService = new AllowanceService(
    repo,
    nudgeService,
    parentService,
    pilotMetricsService
  );
  const schedulerService = new SchedulerService(smsPort);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.use(
    '/api',
    createStudentRouter({
      repo,
      allowanceService,
      authenticatorService,
      nudgeService,
      parentService,
      pilotMetricsService,
    })
  );
  app.use('/api/parent', createParentRouter(parentService));
  app.use('/api/jobs', createJobRouter(schedulerService));
  app.use('/api/admin', createAdminRouter(pilotMetricsService, repo));

  // Structured API error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ValidationError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    if (err instanceof FirestoreRestError) {
      console.error('[FirestoreRestError]', err.message);
      const status = err.status >= 400 && err.status < 500 ? err.status : 502;
      res.status(status).json({ error: err.message });
      return;
    }
    console.error('[Unhandled Server Error]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Allowance Tracker server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
