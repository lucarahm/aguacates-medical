import { Hono } from 'hono';

// TODO: remove stub
export const gradeRoutes = new Hono()
  .post('/sessions/:id/finish', (c) => c.json({ error: 'WS4: finish is not implemented' }, 501))
  .get('/sessions/:id/feedback', (c) => c.json({ error: 'WS4: feedback is not implemented' }, 501));
