import { Router, type NextFunction, type Request, type Response } from 'express';
import { ValidationError } from '../domain/validation.ts';
import { ParentService } from '../services/parentService.ts';

export function createParentRouter(parentService: ParentService): Router {
  const router = Router();

  router.get('/invite/:token', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawToken = String(req.params.token || '');
      const view = await parentService.getPublicInvite(rawToken);
      res.json({ invite: view });
    } catch (err) {
      next(err);
    }
  });

  router.post('/invite/:token/respond', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawToken = String(req.params.token || '');
      const decision = req.body?.decision;
      if (decision !== 'Accepted' && decision !== 'Declined') {
        throw new ValidationError('Decision must be Accepted or Declined', 400);
      }
      const view = await parentService.respondToInvite(rawToken, decision);
      res.json({ invite: view });
    } catch (err) {
      next(err);
    }
  });

  router.get('/summary/:token', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawToken = String(req.params.token || '');
      const view = await parentService.getPublicInvite(rawToken);
      if (view.consentStatus !== 'Granted' || view.parentResponse !== 'Accepted') {
        throw new ValidationError('Summary is only available after consent is granted and accepted.', 403);
      }
      res.json({ summary: view });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
