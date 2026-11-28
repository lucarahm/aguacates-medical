import type { Edge, Node } from '@xyflow/react';

import { isEligible, type CreatorBoard, type CreatorCase, type Demographic, type Mask } from '@aguacate/shared';

export const COLUMN_WIDTH = 300;
const COLUMN_GAP = 180;
const CARD_GAP = 12;
const HEADER_HEIGHT = 98;
const PERSON_HEIGHT = 64;
const CASE_HEIGHT = 84;
const ROW_HEIGHT = 34;
const MASK_HEIGHT = 64;
const ADD_HEIGHT = 44;

export const COLUMNS = ['demographics', 'cases', 'masks'] as const;
export type Column = (typeof COLUMNS)[number];
export const BOARD_WIDTH = COLUMNS.length * COLUMN_WIDTH + (COLUMNS.length - 1) * COLUMN_GAP;

const columnX = (column: Column) => COLUMNS.indexOf(column) * (COLUMN_WIDTH + COLUMN_GAP);

/** The demographic linked to a case in the editor. */
export interface CaseRow {
  demographic: Demographic;
  linked: boolean;
}

export type DemographicNode = Node<{ demographic: Demographic; dim: boolean; active: boolean }, 'demographic'>;
export type CaseNode = Node<{ item: CreatorCase; rows: CaseRow[]; dim: boolean; active: boolean }, 'case'>;
export type MaskNode = Node<{ mask: Mask; active: boolean }, 'mask'>;
export type HeaderNode = Node<{ column: Column; shown: number; total: number }, 'header'>;
export type AddNode = Node<{ column: Column }, 'add'>;
export type BoardNode = DemographicNode | CaseNode | MaskNode | HeaderNode | AddNode;

export type LinkEdge = Edge<Record<string, never>, 'link'>;
export type PatientEdge = Edge<{ code: string | null }, 'patient'>;
export type BoardEdge = LinkEdge | PatientEdge;

/** Node ids carry their kind, so a connection tells what it joins. */
export const nodeId = { demographic: (id: string) => `d:${id}`, case: (id: string) => `c:${id}`, mask: (id: string) => `m:${id}` };
export const rowHandle = (demographicId: string) => `row:${demographicId}`;

export const parseNode = (id: string | null | undefined) => {
  const [kind, ...rest] = (id ?? '').split(':');
  return { kind, id: rest.join(':') };
};

/** The one combination in the editor. `patientId` is set when an existing patient is edited. */
export interface Draft {
  patientId: string | null;
  demographicId: string | null;
  caseId: string | null;
  maskId: string | null;
}

export const EMPTY_DRAFT: Draft = { patientId: null, demographicId: null, caseId: null, maskId: null };

/** What is being dragged: a link that starts at a demographic dims the cases it cannot have, and the reverse. */
export type Dragging = { from: 'demographic'; id: string } | { from: 'case'; id: string } | null;

export const canLink = (board: CreatorBoard, demographicId: string, caseId: string): boolean => {
  const person = board.demographics.find((d) => d.id === demographicId);
  const item = board.cases.find((c) => c.id === caseId);
  return !!person && !!item && isEligible(item.eligibility, person);
};

export type Filters = Record<Column, string>;
export const EMPTY_FILTERS: Filters = { demographics: '', cases: '', masks: '' };

const SEX_WORDS = { female: 'female f woman', male: 'male m man' } as const;

/** Text each column searches. The item in the editor always stays visible. */
const haystack = {
  demographics: (d: Demographic) => `${d.name} ${d.age} ${SEX_WORDS[d.sex]} ${d.job} ${d.country}`,
  cases: (c: CreatorCase) => `${c.title} ${c.diagnosisName} ${c.block} ${c.eligibility.sexes.join(' ')}`,
  masks: (m: Mask) => `${m.name} ${m.tone} ${m.pace} ${m.verbosity} ${m.quirks.join(' ')}`,
};

/** Every query word must start a word of the text, so "male" does not match "female". */
const matches = (text: string, query: string) => {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((q) => words.some((w) => w.startsWith(q)));
};

const stack = <T>(
  column: Column,
  all: T[],
  keep: (item: T) => boolean,
  height: (item: T) => number,
  make: (item: T, y: number) => BoardNode,
): { nodes: BoardNode[]; bottom: number } => {
  const items = all.filter(keep);
  let y = HEADER_HEIGHT + CARD_GAP;
  const x = columnX(column);
  const nodes: BoardNode[] = [
    { id: `h:${column}`, type: 'header', position: { x, y: 0 }, data: { column, shown: items.length, total: all.length }, connectable: false },
  ];
  for (const item of items) {
    nodes.push(make(item, y));
    y += height(item) + CARD_GAP;
  }
  nodes.push({ id: `add:${column}`, type: 'add', position: { x, y }, data: { column }, connectable: false });
  return { nodes, bottom: y + ADD_HEIGHT };
};

/** The board for one combination. `savedCode` labels the line while the edited patient is unchanged. */
export const buildGraph = (board: CreatorBoard, draft: Draft, savedCode: string | null, dragging: Dragging, filters: Filters) => {
  const person = board.demographics.find((d) => d.id === draft.demographicId);
  const rowsOf = (caseId: string): CaseRow[] => (person && draft.caseId === caseId ? [{ demographic: person, linked: draft.maskId !== null }] : []);
  const dimCase = (caseId: string) => dragging?.from === 'demographic' && !canLink(board, dragging.id, caseId);
  const dimPerson = (demographicId: string) => dragging?.from === 'case' && !canLink(board, demographicId, dragging.id);

  const columns = [
    stack(
      'demographics',
      board.demographics,
      (d) => d.id === draft.demographicId || matches(haystack.demographics(d), filters.demographics),
      () => PERSON_HEIGHT,
      (demographic, y) => ({
        id: nodeId.demographic(demographic.id),
        type: 'demographic',
        position: { x: columnX('demographics'), y },
        data: { demographic, dim: dimPerson(demographic.id), active: demographic.id === draft.demographicId },
      }),
    ),
    stack(
      'cases',
      board.cases,
      (c) => c.id === draft.caseId || matches(haystack.cases(c), filters.cases),
      (item) => CASE_HEIGHT + rowsOf(item.id).length * ROW_HEIGHT,
      (item, y) => ({
        id: nodeId.case(item.id),
        type: 'case',
        position: { x: columnX('cases'), y },
        data: { item, rows: rowsOf(item.id), dim: dimCase(item.id), active: item.id === draft.caseId },
      }),
    ),
    stack(
      'masks',
      board.masks,
      (m) => m.id === draft.maskId || matches(haystack.masks(m), filters.masks),
      () => MASK_HEIGHT,
      (mask, y) => ({
        id: nodeId.mask(mask.id),
        type: 'mask',
        position: { x: columnX('masks'), y },
        data: { mask, active: mask.id === draft.maskId },
      }),
    ),
  ];

  const edges: BoardEdge[] = [];
  if (draft.demographicId && draft.caseId) {
    edges.push({
      id: 'draft-link',
      type: 'link',
      source: nodeId.demographic(draft.demographicId),
      sourceHandle: 'out',
      target: nodeId.case(draft.caseId),
      targetHandle: 'in',
      data: {},
      className: draft.maskId ? undefined : 'is-pending',
    });
    if (draft.maskId) {
      edges.push({
        id: 'draft-patient',
        type: 'patient',
        source: nodeId.case(draft.caseId),
        sourceHandle: rowHandle(draft.demographicId),
        target: nodeId.mask(draft.maskId),
        targetHandle: 'in',
        data: { code: savedCode },
      });
    }
  }
  return { nodes: columns.flatMap((c) => c.nodes), edges, height: Math.max(...columns.map((c) => c.bottom)) };
};
