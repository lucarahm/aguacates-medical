import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';

import { HistoryItemSchema, ScoreboardRowSchema } from '@aguacate/shared';

import { identifyStudent, openDatabase } from '../db';
import { seedDatabase } from '../patient/seed';
import { createHistoryRoutes } from './index';

const setup = () => {
  const db = openDatabase(':memory:');
  seedDatabase(db);
  const app = new Hono().route(
    '/api',
    createHistoryRoutes(() => db),
  );
  const get = async (path: string) => {
    const res = await app.request(path);
    return { status: res.status, body: (await res.json()) as unknown };
  };
  return { db, get };
};

describe('demo account', () => {
  test('the seed creates demo_user with admin rights, and logging in finds it', () => {
    const { db } = setup();
    seedDatabase(db);
    const demo = identifyStudent(db, { displayName: 'demo_user', birthDate: '11-11-2001' });
    expect(demo.role).toBe('admin');
  });

  test('demo_user always gets the demo history and scoreboard', async () => {
    const { db, get } = setup();
    const demo = identifyStudent(db, { displayName: 'demo_user', birthDate: '11-11-2001' });
    const history = await get(`/api/history?studentId=${demo.id}`);
    const items = HistoryItemSchema.array().parse(history.body);
    expect(items.length).toBeGreaterThan(5);
    expect(items.every((i) => i.demo === true && i.scores !== null)).toBe(true);

    const board = ScoreboardRowSchema.array().parse((await get(`/api/scoreboard?period=month&studentId=${demo.id}`)).body);
    expect(board.length).toBeGreaterThan(10);
    expect(board.filter((r) => r.isYou).map((r) => r.name)).toEqual(['demo_user']);
  });

  test('other students get real data: an empty history and board on a fresh database', async () => {
    const { db, get } = setup();
    const anna = identifyStudent(db, { displayName: 'Anna Muster', birthDate: '07-03-2001' });
    expect((await get(`/api/history?studentId=${anna.id}`)).body).toEqual([]);
    expect((await get(`/api/scoreboard?period=all&studentId=${anna.id}`)).body).toEqual([]);
  });
});
