import { ReactFlow, ReactFlowProvider, useReactFlow, type Connection, type OnConnectStartParams } from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { CreatorBoard } from '@aguacate/shared';

import { BOARD_WIDTH, buildGraph, canLink, parseNode, type BoardEdge, type BoardNode, type Draft, type Dragging } from './graph';
import { BoardActionsContext, edgeTypes, nodeTypes, type BoardActions } from './nodes';

import '@xyflow/react/dist/base.css';

export interface BoardProps {
  board: CreatorBoard;
  draft: Draft;
  savedCode: string | null;
  actions: BoardActions;
  onChange: (draft: Draft) => void;
}

/** A connection as demographic, case and mask ids, whichever end the drag started from. */
const readConnection = (c: Connection | BoardEdge) => {
  const source = parseNode(c.source);
  const target = parseNode(c.target);
  const [a, b] = source.kind === 'd' || source.kind === 'c' ? [source, target] : [target, source];
  const handle = (a === source ? c.sourceHandle : c.targetHandle) ?? '';
  if (a.kind === 'd' && b.kind === 'c') {
    return { kind: 'link' as const, demographicId: a.id, caseId: b.id };
  }
  if (a.kind === 'c' && b.kind === 'm' && handle.startsWith('row:')) {
    return { kind: 'mask' as const, maskId: b.id };
  }
  return null;
};

/** Fits the three columns to the width. The board does not pan or zoom; the page scrolls instead. */
const useFitWidth = (ref: React.RefObject<HTMLDivElement | null>) => {
  const flow = useReactFlow();
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const fit = () => {
      const next = Math.min(1, el.clientWidth / BOARD_WIDTH);
      setZoom(next);
      void flow.setViewport({ x: (el.clientWidth - BOARD_WIDTH * next) / 2, y: 0, zoom: next });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [flow, ref]);
  return zoom;
};

const Flow = ({ board, draft, savedCode, actions, onChange }: BoardProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<Dragging>(null);
  const { nodes, edges, height } = useMemo(
    () => buildGraph(board, draft, savedCode, dragging, actions.filters),
    [board, draft, savedCode, dragging, actions.filters],
  );
  const zoom = useFitWidth(ref);

  const isValidConnection = useCallback(
    (c: Connection | BoardEdge) => {
      const read = readConnection(c);
      if (!read) {
        return false;
      }
      if (read.kind === 'mask') {
        return true;
      }
      return canLink(board, read.demographicId, read.caseId);
    },
    [board],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      const read = readConnection(c);
      if (read?.kind === 'link' && canLink(board, read.demographicId, read.caseId)) {
        const same = read.demographicId === draft.demographicId && read.caseId === draft.caseId;
        onChange({ ...draft, demographicId: read.demographicId, caseId: read.caseId, maskId: same ? draft.maskId : null });
      }
      if (read?.kind === 'mask') {
        onChange({ ...draft, maskId: read.maskId });
      }
    },
    [board, draft, onChange],
  );

  const onConnectStart = useCallback((_: unknown, { nodeId, handleId }: OnConnectStartParams) => {
    const node = parseNode(nodeId);
    if (node.kind === 'd') {
      setDragging({ from: 'demographic', id: node.id });
    } else if (node.kind === 'c' && handleId === 'in') {
      setDragging({ from: 'case', id: node.id });
    }
  }, []);

  return (
    <div ref={ref} className='creator-board' style={{ height: height * zoom + 8 }}>
      <BoardActionsContext.Provider value={actions}>
        <ReactFlow<BoardNode, BoardEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          isValidConnection={isValidConnection}
          onConnect={onConnect}
          onConnectStart={onConnectStart}
          onConnectEnd={() => setDragging(null)}
          nodesDraggable={false}
          elementsSelectable={false}
          panOnDrag={false}
          panOnScroll={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          minZoom={0.2}
          maxZoom={1}
          connectionRadius={36}
        />
      </BoardActionsContext.Provider>
    </div>
  );
};

export const Board = (props: BoardProps) => (
  <ReactFlowProvider>
    <Flow {...props} />
  </ReactFlowProvider>
);
