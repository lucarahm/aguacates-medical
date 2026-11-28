import { PanOnScrollMode, ReactFlow, ReactFlowProvider, useReactFlow, type Connection, type OnConnectStartParams } from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { CreatorBoard } from '@aguacate/shared';

import { BOARD_WIDTH, buildGraph, canLink, parseNode, type BoardEdge, type BoardNode, type Dragging, type Pair } from './graph';
import { BoardActionsContext, edgeTypes, nodeTypes, type BoardActions } from './nodes';

import '@xyflow/react/dist/base.css';

export interface BoardProps {
  board: CreatorBoard;
  pending: Pair[];
  actions: BoardActions;
  onLink: (pair: Pair) => void;
  onPatient: (pair: Pair, maskId: string) => void;
}

/** A connection as demographic, case and mask ids, whichever end the drag started from. */
const readConnection = (c: Connection | BoardEdge) => {
  const source = parseNode(c.source);
  const target = parseNode(c.target);
  const [a, b] = source.kind === 'd' || source.kind === 'c' ? [source, target] : [target, source];
  const handle = (a === source ? c.sourceHandle : c.targetHandle) ?? '';
  if (a.kind === 'd' && b.kind === 'c') {
    return { kind: 'link' as const, pair: { demographicId: a.id, caseId: b.id } };
  }
  if (a.kind === 'c' && b.kind === 'm' && handle.startsWith('row:')) {
    return { kind: 'patient' as const, pair: { demographicId: handle.slice(4), caseId: a.id }, maskId: b.id };
  }
  return null;
};

/** Fits the three columns to the width and starts at the top; the board then scrolls vertically. */
const useFitWidth = (ref: React.RefObject<HTMLDivElement | null>) => {
  const flow = useReactFlow();
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const fit = () => {
      const zoom = Math.min(1, (el.clientWidth - 48) / BOARD_WIDTH);
      void flow.setViewport({ x: (el.clientWidth - BOARD_WIDTH * zoom) / 2, y: 24, zoom });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [flow, ref]);
};

const Flow = ({ board, pending, actions, onLink, onPatient }: BoardProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<Dragging>(null);
  const { nodes, edges } = useMemo(() => buildGraph(board, pending, dragging), [board, pending, dragging]);
  useFitWidth(ref);

  const isValidConnection = useCallback(
    (c: Connection | BoardEdge) => {
      const read = readConnection(c);
      if (!read) {
        return false;
      }
      return read.kind === 'patient' || canLink(board, read.pair.demographicId, read.pair.caseId);
    },
    [board],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      const read = readConnection(c);
      if (read?.kind === 'link' && canLink(board, read.pair.demographicId, read.pair.caseId)) {
        onLink(read.pair);
      }
      if (read?.kind === 'patient') {
        onPatient(read.pair, read.maskId);
      }
    },
    [board, onLink, onPatient],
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
    <div ref={ref} className='creator-board'>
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
          panOnScroll
          panOnScrollMode={PanOnScrollMode.Vertical}
          zoomOnScroll={false}
          zoomOnDoubleClick={false}
          minZoom={0.3}
          maxZoom={1.2}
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
