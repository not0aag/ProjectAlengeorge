import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/authenticate.js';

export function createAdminRouter(deps) {
  const router = Router();
  router.use(authenticate(deps), requireRole('admin'));

  router.get('/users', (req, res) => {
    res.json({ users: deps.db.listUsers() });
  });

  router.get('/audit', (req, res) => {
    const limit = Math.min(Number.parseInt(req.query.limit, 10) || 100, 250);
    res.json({ events: deps.audit.list(limit) });
  });

  return router;
}
