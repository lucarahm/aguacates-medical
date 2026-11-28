import type { Block, CaseAggregate, Mask } from '@aguacate/shared';

import { listCasesForBlock, listMasks } from './loader';

import type { Db } from '../db';

export interface CasePick {
  item: CaseAggregate;
  mask: Mask;
}

const randomOf = <T>(items: T[]): T | undefined => items[Math.floor(Math.random() * items.length)];

// TODO: remove stub
// Ignores the requested level and the student's recent sessions; WS3 replaces it with the weighted level picker.
export const pickCaseAndMask = (db: Db, block: Block): CasePick | undefined => {
  const allMasks = listMasks(db);
  const pairs = listCasesForBlock(db, block).flatMap((item) =>
    allMasks.filter((mask) => !item.excludedMaskIds.includes(mask.id)).map((mask) => ({ item, mask })),
  );
  return randomOf(pairs);
};
