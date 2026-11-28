import { useCallback, useState } from 'react';

import { postJson } from '@/app/api';

import { IdentifyResponseSchema, type IdentifyRequest } from '@aguacate/shared';

export interface Student {
  id: string;
  displayName: string;
  birthDate: string;
}

const STORAGE_KEY = 'cate-student';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null) => {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Private windows can block storage; the student then signs in again next time.
  }
};

/** Digits only, with the dashes inserted while the student types: `07032001` becomes `07-03-2001`. */
export const formatBirthDate = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('-');
};

/** `dd-mm-yyyy` and a real calendar date in the past. */
export const isValidBirthDate = (value: string): boolean => {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  if (!match) {
    return false;
  }
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real && year >= 1900 && date.getTime() < Date.now();
};

export const initialOf = (name: string): string => name.replace(/[^\p{L}]/gu, '').slice(0, 1) || '?';

const load = (): Student | null => {
  try {
    const value = JSON.parse(read(STORAGE_KEY) ?? 'null') as Student | null;
    return value && typeof value.id === 'string' && typeof value.displayName === 'string' && typeof value.birthDate === 'string' ? value : null;
  } catch {
    return null;
  }
};

export const useStudent = () => {
  const [student, setStudent] = useState<Student | null>(load);

  const identify = useCallback(async (displayName: string, birthDate: string) => {
    const body: IdentifyRequest = { displayName: displayName.trim(), birthDate };
    const found = await postJson('/students/identify', body, IdentifyResponseSchema);
    const next: Student = { id: found.id, displayName: found.displayName, birthDate: found.birthDate };
    write(STORAGE_KEY, JSON.stringify(next));
    setStudent(next);
    return next;
  }, []);

  const signOut = useCallback(() => {
    write(STORAGE_KEY, null);
    setStudent(null);
  }, []);

  return { student, identify, signOut };
};
