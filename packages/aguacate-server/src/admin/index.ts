import { Hono } from 'hono';

// TODO: remove stub
export const adminRoutes = new Hono().get('/admin/sessions', (c) => c.json({ error: 'WS4: admin is not implemented' }, 501));
