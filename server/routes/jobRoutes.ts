import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireCronSecret } from '../middleware/authMiddleware.ts';
import { SchedulerService } from '../services/schedulerService.ts';

export function createJobRouter(schedulerService: SchedulerService): Router {
  const router = Router();
  router.use(requireCronSecret);

  router.post('/close-overdue-periods', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await schedulerService.closeOverduePeriods();
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/weekend-reminders', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const force = req.query.force === 'true';
      const result = await schedulerService.runWeekendReminders(force);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
