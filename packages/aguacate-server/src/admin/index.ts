import { Hono } from 'hono';

export const adminRoutes = new Hono().get('/admin/sessions', (c) => c.json({ error: 'WS4: admin is not implemented' }, 501));
