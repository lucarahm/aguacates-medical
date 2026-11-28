import { useCallback, useEffect, useState } from 'react';

import { getJson, postJson } from '@/app/api';

import { IdentifyResponseSchema, StudentProfileSchema, type IdentifyRequest, type Role } from '@aguacate/shared';

export interface Student {
  id: string;
  displayName: string;
  birthDate: string;
  role: Role;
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
    return value && typeof value.id === 'string' && typeof value.displayName === 'string' && typeof value.birthDate === 'string'
      ? { ...value, role: value.role === 'creator' || value.role === 'admin' ? value.role : 'student' }
      : null;
  } catch {
    return null;
  }
};

export const useStudent = () => {
  const [student, setStudent] = useState<Student | null>(load);

  const identify = useCallback(async (displayName: string, birthDate: string) => {
    const body: IdentifyRequest = { displayName: displayName.trim(), birthDate };
    const found = await postJson('/students/identify', body, IdentifyResponseSchema);
    const next: Student = { id: found.id, displayName: found.displayName, birthDate: found.birthDate, role: found.role };
    write(STORAGE_KEY, JSON.stringify(next));
    setStudent(next);
    return next;
  }, []);

  // The role is set by hand in the database, so a stored student fetches it again on every load.
  const id = student?.id;
  useEffect(() => {
    if (!id) {
      return;
    }
    let active = true;
    const refresh = async () => {
      const profile = await getJson(`/students/${id}`, StudentProfileSchema).catch(() => null);
      if (!active || !profile) {
        return;
      }
      setStudent((current) => {
        if (!current || current.id !== profile.id || current.role === profile.role) {
          return current;
        }
        const next = { ...current, role: profile.role };
        write(STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    };
    void refresh();
    return () => {
      active = false;
    };
  }, [id]);

  const signOut = useCallback(() => {
    write(STORAGE_KEY, null);
    setStudent(null);
  }, []);

  return { student, identify, signOut };
};
