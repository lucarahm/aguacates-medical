import { Hono } from 'hono';

import { adminRoutes } from './admin';
import { creatorRoutes } from './creator';
import { env } from './env';
import { gradeRoutes } from './grader';
import { historyRoutes } from './history';
import { patientRoutes } from './patient';

const app = new Hono()
  .get('/api/health', (c) => c.json({ ok: true }))
  .route('/api', patientRoutes)
  .route('/api', creatorRoutes)
  .route('/api', gradeRoutes)
  .route('/api', historyRoutes)
  .route('/api', adminRoutes);

export default {
  port: env.PORT,
  fetch: app.fetch,
};
