import type { Block } from '@aguacate/shared';

import { getPatientByCode, listPatientsForBlock, type LoadedPatient } from './loader';

import type { Db } from '../db';

const randomOf = <T>(items: T[]): T | undefined => items[Math.floor(Math.random() * items.length)];

// TODO: remove stub
// Ignores the requested level and the student's recent sessions; WS3 replaces it with the weighted level picker.
/** A random playable patient of the block, or exactly the patient with this code. */
export const pickPatient = (db: Db, block: Block, code?: string): LoadedPatient | undefined =>
  code ? getPatientByCode(db, code) : randomOf(listPatientsForBlock(db, block));
