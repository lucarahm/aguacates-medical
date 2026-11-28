import { Hono } from 'hono';

export const creatorRoutes = new Hono()
  .get('/creator/cases', (c) => c.json({ error: 'WS3: patient creator is not implemented' }, 501))
  .get('/creator/masks', (c) => c.json({ error: 'WS3: patient creator is not implemented' }, 501));
