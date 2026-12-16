import { Router, type NextFunction, type Request, type Response } from 'express';
import { createRequireTotpVerified, requireAdminAuth } from '../middleware/authMiddleware.ts';
import { AllowanceRepository } from '../repositories/allowanceRepository.ts';
import { PilotMetricsService } from '../services/pilotMetricsService.ts';

export function createAdminRouter(
  pilotMetricsService: PilotMetricsService,
  repo: AllowanceRepository
): Router {
  const router = Router();
  router.use(requireAdminAuth);
  router.use(createRequireTotpVerified(repo));

  router.get('/metrics', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await pilotMetricsService.getSummary(req.authUser!.idToken);
      res.json({ metrics: summary });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
