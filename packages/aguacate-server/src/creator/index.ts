import { Hono } from 'hono';

// TODO: remove stub
export const creatorRoutes = new Hono()
  .get('/creator/cases', (c) => c.json({ error: 'WS0: patient creator is not implemented' }, 501))
  .get('/creator/masks', (c) => c.json({ error: 'WS0: patient creator is not implemented' }, 501));
