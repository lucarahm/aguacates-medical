import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const request = async <T extends z.ZodType>(path: string, schema: T, init?: RequestInit): Promise<z.infer<T>> => {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!res.ok) {
    throw new ApiError(res.status, await res.text());
  }
  return schema.parse(await res.json());
};

export const getJson = <T extends z.ZodType>(path: string, schema: T, init?: RequestInit) => request(path, schema, init);

export const postJson = <T extends z.ZodType>(path: string, body: unknown, schema: T, init?: RequestInit) =>
  request(path, schema, { ...init, method: 'POST', body: JSON.stringify(body) });
