import { Hono } from 'hono';

import { adminRoutes } from './admin';
import { creatorRoutes } from './creator';
import { getDb } from './db/instance';
import { env } from './env';
import { examinationRoutes } from './examinations';
import { feedbackLabRoutes, gradeRoutes } from './grader';
import { historyRoutes } from './history';
import { patientRoutes, seedDatabase } from './patient';
import { getVoiceQuota, peekVoiceQuota, upgradeVoiceSocket, voiceSocketHandlers, VOICE_SOCKET_PATH } from './realtime';
import { studentRoutes } from './students';
import { voiceLabRoutes } from './voice-lab';

const seeded = seedDatabase(getDb());
console.log(
  `seed: ${seeded.diagnoses} diagnoses, ${seeded.masks} masks, ${seeded.cases} cases, ${seeded.examinations} examinations, ${seeded.demographics} demographics, ${seeded.patients} patients`,
);

void getVoiceQuota().then((quota) =>
  console.log(quota ? `voice quota: ${quota.status}, ${quota.remaining} of ${quota.limit} credits left` : 'voice quota: unknown'),
);

const app = new Hono()
  .get('/api/health', (c) => c.json({ ok: true, voice: peekVoiceQuota() ?? { status: 'unknown' } }))
  .route('/api', studentRoutes)
  .route('/api', patientRoutes)
  .route('/api', examinationRoutes)
  .route('/api', creatorRoutes)
  .route('/api', gradeRoutes)
  .route('/api', historyRoutes)
  .route('/api', adminRoutes);

// Development only: the voice lab compares voices and models on a real patient prompt; the feedback lab creates graded test sessions.
if (process.env.NODE_ENV !== 'production') {
  app.route('/api', voiceLabRoutes);
  app.route('/api', feedbackLabRoutes);
}

export default {
  port: env.PORT,
  fetch: (request: Request, server: Parameters<typeof upgradeVoiceSocket>[1]) =>
    new URL(request.url).pathname === VOICE_SOCKET_PATH ? upgradeVoiceSocket(request, server) : app.fetch(request),
  websocket: voiceSocketHandlers,
};
