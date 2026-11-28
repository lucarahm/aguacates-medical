import { Hono } from 'hono';

// TODO: remove stub
export const patientRoutes = new Hono().post('/sessions', (c) => c.json({ error: 'WS3: POST /api/sessions is not implemented' }, 501));
