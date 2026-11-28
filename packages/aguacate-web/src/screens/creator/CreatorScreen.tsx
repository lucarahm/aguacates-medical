import { useCallback, useMemo, useState } from 'react';

import { navigate } from '@/app/router';
import { DashBackdrop } from '@/components/DashBackdrop';
import { ConfirmDialog } from '@/components/Dialog';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { MenuBar } from '@/components/Menu';
import { useToast } from '@/components/Toast';

import type { Student } from '@/lib/student';

import { creatorApi, useBoard } from './api';
import { Board } from './Board';
import { CaseForm } from './CaseForm';
import { DemographicForm } from './DemographicForm';
import { MaskForm } from './MaskForm';

import type { Column, Pair } from './graph';
import type { BoardActions } from './nodes';

import './creator.css';

type Confirm = { title: string; text: string; label: string; run: () => Promise<void> } | null;

export const CreatorScreen = ({ student }: { student: Student }) => {
  const toast = useToast();
  const api = useMemo(() => creatorApi(student.id), [student.id]);
  const { board, error, reload } = useBoard(api);
  const [pending, setPending] = useState<Pair[]>([]);
  const [open, setOpen] = useState<Column | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const fail = useCallback((err: unknown) => toast(err instanceof Error ? err.message : String(err)), [toast]);

  const onLink = useCallback(
    (pair: Pair) => {
      setPending((list) => (list.some((p) => p.demographicId === pair.demographicId && p.caseId === pair.caseId) ? list : [...list, pair]));
      toast('Linked. Now drag from the new row to a personality.');
    },
    [toast],
  );

  const onPatient = useCallback(
    async (pair: Pair, maskId: string) => {
      try {
        const patient = await api.addPatient({ ...pair, maskId });
        await reload();
        setPending((list) => list.filter((p) => !(p.demographicId === pair.demographicId && p.caseId === pair.caseId)));
        toast(`Patient ${patient.code} is in the pool.`);
      } catch (err) {
        fail(err);
      }
    },
    [api, reload, toast, fail],
  );

  const actions = useMemo<BoardActions>(
    () => ({
      add: setOpen,
      copyCode: (code) => {
        void navigator.clipboard
          ?.writeText(code)
          .then(() => toast(`Copied ${code}.`))
          .catch(() => toast(code));
      },
      removePatient: (patientId, code) =>
        setConfirm({
          title: `Remove patient ${code}?`,
          text: 'Students can no longer get this combination, and the code stops working. Past sessions keep their copy.',
          label: 'Remove',
          run: async () => {
            await api.removePatient(patientId);
            await reload();
          },
        }),
      removeRow: (caseId, demographicId) => {
        const linked = board?.patients.filter((p) => p.caseId === caseId && p.demographicId === demographicId) ?? [];
        const drop = () => setPending((list) => list.filter((p) => !(p.caseId === caseId && p.demographicId === demographicId)));
        if (linked.length === 0) {
          drop();
          return;
        }
        setConfirm({
          title: `Remove ${linked.length} patient${linked.length === 1 ? '' : 's'}?`,
          text: 'This removes the demographic from the case and every personality linked from this row. Their codes stop working.',
          label: 'Remove',
          run: async () => {
            await Promise.all(linked.map((p) => api.removePatient(p.id)));
            drop();
            await reload();
          },
        });
      },
    }),
    [api, board, reload, toast],
  );

  const close = useCallback(() => setOpen(null), []);

  return (
    <div className='screen dash-screen creator-screen'>
      <DashBackdrop />
      <MenuBar label='Patient creator menu bar'>
        <span className='menubar__brand'>
          <Logo className='menubar__logo' />
          CATE AI
        </span>
        <button className='menu__trigger' type='button' onClick={() => navigate({ name: 'session' })}>
          <Icon name='arrowLeft' size='xs' />
          Dashboard
        </button>
        <span className='menubar__end creator-screen__title'>Patient creator</span>
      </MenuBar>

      <main className='creator'>
        <header className='creator__head'>
          <h1 className='creator__title'>Patient creator</h1>
          <p className='creator__lead'>
            Drag a demographic onto a case, then drag from its row to a personality. Each finished line is one patient with its own code, and it joins
            the random pool at once.
          </p>
        </header>
        {error && (
          <p className='creator-error' role='alert'>
            {error}
          </p>
        )}
        {board ? (
          <Board board={board} pending={pending} actions={actions} onLink={onLink} onPatient={(pair, maskId) => void onPatient(pair, maskId)} />
        ) : (
          !error && <p className='creator__loading'>Loading the board…</p>
        )}
      </main>

      {open === 'demographics' && (
        <DemographicForm
          onClose={close}
          onSave={async (body) => {
            const made = await api.addDemographic(body);
            await reload();
            close();
            toast(`${made.name} added.`);
          }}
        />
      )}
      {open === 'cases' && board && (
        <CaseForm
          board={board}
          draft={api.draftCase}
          onClose={close}
          onSave={async (body) => {
            const made = await api.addCase(body);
            await reload();
            close();
            toast(`"${made.title}" added. Link demographics to it.`);
          }}
        />
      )}
      {open === 'masks' && (
        <MaskForm
          onClose={close}
          onSave={async (body) => {
            const made = await api.addMask(body);
            await reload();
            close();
            toast(`${made.name} added.`);
          }}
        />
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ''}
        text={confirm?.text ?? ''}
        confirmLabel={confirm?.label ?? 'OK'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const run = confirm?.run;
          setConfirm(null);
          void run?.().catch(fail);
        }}
      />
    </div>
  );
};
