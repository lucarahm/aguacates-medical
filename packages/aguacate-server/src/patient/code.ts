import { eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';

import { tables } from '@aguacate/shared/db';

import type { Db } from '../db';

/** Eight digits from a hash of the combination. The salt changes the digits after a collision. */
export const patientCode = (demographicId: string, caseId: string, maskId: string, salt = 0): string => {
  const digest = createHash('sha256').update(`${demographicId}|${caseId}|${maskId}|${salt}`).digest();
  return String(digest.readUInt32BE(0) % 100_000_000).padStart(8, '0');
};

type Tx = Pick<Db, 'select'>;

/** The first code for this combination that no other patient uses yet. */
export const freeCode = (db: Tx, demographicId: string, caseId: string, maskId: string): string => {
  for (let salt = 0; ; salt++) {
    const code = patientCode(demographicId, caseId, maskId, salt);
    const taken = db.select().from(tables.patients).where(eq(tables.patients.code, code)).get();
    if (!taken || (taken.demographicId === demographicId && taken.caseId === caseId && taken.maskId === maskId)) {
      return code;
    }
  }
};
