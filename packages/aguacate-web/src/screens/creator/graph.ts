import type { Edge, Node } from '@xyflow/react';

import { isEligible, type CreatorBoard, type CreatorCase, type Demographic, type Mask } from '@aguacate/shared';

export const COLUMN_WIDTH = 300;
const COLUMN_GAP = 180;
const CARD_GAP = 12;
const HEADER_HEIGHT = 56;
const PERSON_HEIGHT = 64;
const CASE_HEIGHT = 84;
const ROW_HEIGHT = 34;
const MASK_HEIGHT = 64;

export const COLUMNS = ['demographics', 'cases', 'masks'] as const;
export type Column = (typeof COLUMNS)[number];
export const BOARD_WIDTH = COLUMNS.length * COLUMN_WIDTH + (COLUMNS.length - 1) * COLUMN_GAP;

const columnX = (column: Column) => COLUMNS.indexOf(column) * (COLUMN_WIDTH + COLUMN_GAP);

/** A demographic linked to a case. `patients` counts the personalities linked from this row. */
export interface CaseRow {
  demographic: Demographic;
  patients: number;
}

export type DemographicNode = Node<{ demographic: Demographic; dim: boolean }, 'demographic'>;
export type CaseNode = Node<{ item: CreatorCase; rows: CaseRow[]; dim: boolean }, 'case'>;
export type MaskNode = Node<{ mask: Mask }, 'mask'>;
export type HeaderNode = Node<{ column: Column; count: number }, 'header'>;
export type AddNode = Node<{ column: Column }, 'add'>;
export type BoardNode = DemographicNode | CaseNode | MaskNode | HeaderNode | AddNode;

export type LinkEdge = Edge<Record<string, never>, 'link'>;
export type PatientEdge = Edge<{ patientId: string; code: string }, 'patient'>;
export type BoardEdge = LinkEdge | PatientEdge;

/** Node ids carry their kind, so a connection tells what it joins. */
export const nodeId = { demographic: (id: string) => `d:${id}`, case: (id: string) => `c:${id}`, mask: (id: string) => `m:${id}` };
export const rowHandle = (demographicId: string) => `row:${demographicId}`;

export const parseNode = (id: string | null | undefined) => {
  const [kind, ...rest] = (id ?? '').split(':');
  return { kind, id: rest.join(':') };
};

export interface Pair {
  demographicId: string;
  caseId: string;
}

/** What is being dragged: a link that starts at a demographic dims the cases it cannot have, and the reverse. */
export type Dragging = { from: 'demographic'; id: string } | { from: 'case'; id: string } | null;

export const canLink = (board: CreatorBoard, demographicId: string, caseId: string): boolean => {
  const person = board.demographics.find((d) => d.id === demographicId);
  const item = board.cases.find((c) => c.id === caseId);
  return !!person && !!item && isEligible(item.eligibility, person);
};

/** Rows per case: every demographic with a patient on this case, plus links that wait for a personality. */
export const rowsOf = (board: CreatorBoard, pending: Pair[], caseId: string): CaseRow[] => {
  const ids = [
    ...new Set([
      ...board.patients.filter((p) => p.caseId === caseId).map((p) => p.demographicId),
      ...pending.filter((p) => p.caseId === caseId).map((p) => p.demographicId),
    ]),
  ];
  return ids.flatMap((id) => {
    const demographic = board.demographics.find((d) => d.id === id);
    return demographic ? [{ demographic, patients: board.patients.filter((p) => p.caseId === caseId && p.demographicId === id).length }] : [];
  });
};

const stack = <T>(column: Column, items: T[], height: (item: T) => number, make: (item: T, y: number) => BoardNode): BoardNode[] => {
  let y = HEADER_HEIGHT + CARD_GAP;
  const x = columnX(column);
  const nodes: BoardNode[] = [
    { id: `h:${column}`, type: 'header', position: { x, y: 0 }, data: { column, count: items.length }, connectable: false },
  ];
  for (const item of items) {
    nodes.push(make(item, y));
    y += height(item) + CARD_GAP;
  }
  nodes.push({ id: `add:${column}`, type: 'add', position: { x, y }, data: { column }, connectable: false });
  return nodes;
};

export const buildGraph = (board: CreatorBoard, pending: Pair[], dragging: Dragging): { nodes: BoardNode[]; edges: BoardEdge[] } => {
  const rows = new Map(board.cases.map((c) => [c.id, rowsOf(board, pending, c.id)]));
  const dimCase = (caseId: string) => dragging?.from === 'demographic' && !canLink(board, dragging.id, caseId);
  const dimPerson = (demographicId: string) => dragging?.from === 'case' && !canLink(board, demographicId, dragging.id);

  const nodes = [
    ...stack(
      'demographics',
      board.demographics,
      () => PERSON_HEIGHT,
      (demographic, y) => ({
        id: nodeId.demographic(demographic.id),
        type: 'demographic',
        position: { x: columnX('demographics'), y },
        data: { demographic, dim: dimPerson(demographic.id) },
      }),
    ),
    ...stack(
      'cases',
      board.cases,
      (item) => CASE_HEIGHT + (rows.get(item.id)?.length ?? 0) * ROW_HEIGHT,
      (item, y) => ({
        id: nodeId.case(item.id),
        type: 'case',
        position: { x: columnX('cases'), y },
        data: { item, rows: rows.get(item.id) ?? [], dim: dimCase(item.id) },
      }),
    ),
    ...stack(
      'masks',
      board.masks,
      () => MASK_HEIGHT,
      (mask, y) => ({ id: nodeId.mask(mask.id), type: 'mask', position: { x: columnX('masks'), y }, data: { mask } }),
    ),
  ];

  const links: LinkEdge[] = [...rows].flatMap(([caseId, caseRows]) =>
    caseRows.map((row) => ({
      id: `dc:${row.demographic.id}:${caseId}`,
      type: 'link',
      source: nodeId.demographic(row.demographic.id),
      sourceHandle: 'out',
      target: nodeId.case(caseId),
      targetHandle: 'in',
      data: {},
      className: row.patients === 0 ? 'is-pending' : undefined,
    })),
  );
  const patients: PatientEdge[] = board.patients.map((p) => ({
    id: `p:${p.id}`,
    type: 'patient',
    source: nodeId.case(p.caseId),
    sourceHandle: rowHandle(p.demographicId),
    target: nodeId.mask(p.maskId),
    targetHandle: 'in',
    data: { patientId: p.id, code: p.code },
  }));
  return { nodes, edges: [...links, ...patients] };
};
