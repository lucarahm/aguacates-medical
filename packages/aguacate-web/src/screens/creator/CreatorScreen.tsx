import { useCallback, useMemo, useRef, useState } from 'react';

import { ApiError } from '@/app/api';
import { navigate, patientLink } from '@/app/router';
import { DashBackdrop } from '@/components/DashBackdrop';
import { ConfirmDialog } from '@/components/Dialog';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { MenuBar } from '@/components/Menu';
import { useToast } from '@/components/Toast';

import type { Patient } from '@aguacate/shared';

import type { Student } from '@/lib/student';

import { creatorApi, useBoard } from './api';
import { Board } from './Board';
import { CaseForm } from './CaseForm';
import { DemographicForm } from './DemographicForm';
import { EMPTY_DRAFT, EMPTY_FILTERS, type Column, type Draft, type Filters } from './graph';
import { MaskForm } from './MaskForm';
import { PatientTable } from './PatientTable';

import type { BoardActions } from './nodes';

import './creator.css';

type Confirm = { title: string; text: string; label: string; run: () => Promise<void> } | null;

const messageOf = (err: unknown) => {
  if (err instanceof ApiError) {
    try {
      return (JSON.parse(err.message) as { error?: string }).error ?? err.message;
    } catch {
      return err.message;
    }
  }
  return err instanceof Error ? err.message : String(err);
};

export const CreatorScreen = ({ student }: { student: Student }) => {
  const toast = useToast();
  const api = useMemo(() => creatorApi(student.id), [student.id]);
  const { board, error, reload } = useBoard(api);
  /** Null hides the editor. It opens for New patient or for Edit on a row. */
  const [draft, setDraft] = useState<Draft | null>(null);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [open, setOpen] = useState<Column | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [saving, setSaving] = useState(false);
  const [recentId, setRecentId] = useState<string | null>(null);
  const editor = useRef<HTMLElement>(null);

  const fail = useCallback((err: unknown) => toast(messageOf(err)), [toast]);
  const editing = (draft && board?.patients.find((p) => p.id === draft.patientId)) ?? null;
  const unchanged =
    !!draft && !!editing && editing.demographicId === draft.demographicId && editing.caseId === draft.caseId && editing.maskId === draft.maskId;
  const complete = !!draft?.demographicId && !!draft.caseId && !!draft.maskId;

  const share = useCallback(
    (code: string) => {
      const link = patientLink(code);
      void navigator.clipboard
        ?.writeText(link)
        .then(() => toast(`Link copied. Anyone with it can start patient ${code}.`))
        .catch(() => toast(link));
    },
    [toast],
  );

  // The editor mounts on open, so scroll after it rendered.
  const reveal = () => requestAnimationFrame(() => editor.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));

  const edit = (patient: Patient) => {
    setDraft({ patientId: patient.id, demographicId: patient.demographicId, caseId: patient.caseId, maskId: patient.maskId });
    reveal();
  };

  const startNew = () => {
    setDraft(EMPTY_DRAFT);
    reveal();
  };

  const save = async () => {
    if (!complete || !draft?.demographicId || !draft.caseId || !draft.maskId) {
      return;
    }
    const body = { demographicId: draft.demographicId, caseId: draft.caseId, maskId: draft.maskId };
    setSaving(true);
    try {
      const saved = draft.patientId ? await api.updatePatient(draft.patientId, body) : await api.addPatient(body);
      await reload();
      setDraft(null);
      setRecentId(saved.id);
      toast(draft.patientId ? `Patient ${saved.code} saved. Its code and links stay the same.` : `Patient ${saved.code} is in the pool.`);
    } catch (err) {
      fail(err);
    }
    setSaving(false);
  };

  const remove = (patient: Patient) =>
    setConfirm({
      title: `Remove patient ${patient.code}?`,
      text: 'Students can no longer get this combination, and its code and link stop working. Past sessions keep their copy.',
      label: 'Remove',
      run: async () => {
        await api.removePatient(patient.id);
        setDraft((d) => (d?.patientId === patient.id ? null : d));
        await reload();
      },
    });

  const actions = useMemo<BoardActions>(
    () => ({
      add: setOpen,
      unlinkDemographic: () => setDraft((d) => d && { ...d, demographicId: null, caseId: null, maskId: null }),
      unlinkMask: () => setDraft((d) => d && { ...d, maskId: null }),
      filters,
      setFilter: (column, query) => setFilters((f) => ({ ...f, [column]: query })),
    }),
    [filters],
  );

  const close = useCallback(() => setOpen(null), []);
  const nameOf = {
    demographic: board?.demographics.find((d) => d.id === draft?.demographicId)?.name,
    case: board?.cases.find((c) => c.id === draft?.caseId)?.title,
    mask: board?.masks.find((m) => m.id === draft?.maskId)?.name,
  };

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
            A patient is one demographic, one case and one personality. Every patient joins the random pool at once, and its code or link starts it
            directly.
          </p>
        </header>
        {error && (
          <p className='creator-error' role='alert'>
            {error}
          </p>
        )}
        {!board && !error && <p className='creator__loading'>Loading…</p>}
        {board && (
          <>
            <PatientTable
              board={board}
              editingId={draft?.patientId ?? null}
              recentId={recentId}
              onEdit={edit}
              onShare={share}
              onRemove={remove}
              onNew={startNew}
            />

            {draft && (
              <section ref={editor} className='editor glass glass--frost' aria-labelledby='editor-title'>
                <div className='editor__bar'>
                  <div>
                    <h2 className='editor__title' id='editor-title'>
                      {editing ? `Edit patient ${editing.code}` : 'New patient'}
                    </h2>
                    <p className='editor__steps'>
                      <span className={nameOf.demographic ? 'is-set' : ''}>{nameOf.demographic ?? 'Demographic'}</span>
                      <Icon name='chevRight' size='xs' />
                      <span className={nameOf.case ? 'is-set' : ''}>{nameOf.case ?? 'Case'}</span>
                      <Icon name='chevRight' size='xs' />
                      <span className={nameOf.mask ? 'is-set' : ''}>{nameOf.mask ?? 'Personality'}</span>
                    </p>
                  </div>
                  <div className='editor__actions'>
                    {editing && (
                      <button className='btn' type='button' onClick={() => share(editing.code)}>
                        Copy link
                      </button>
                    )}
                    <button
                      className='btn'
                      type='button'
                      onClick={() =>
                        setDraft(
                          editing ? { ...draft, demographicId: editing.demographicId, caseId: editing.caseId, maskId: editing.maskId } : EMPTY_DRAFT,
                        )
                      }>
                      {editing ? 'Undo changes' : 'Clear'}
                    </button>
                    <button className='btn btn--primary' type='button' disabled={!complete || unchanged || saving} onClick={() => void save()}>
                      {saving ? 'Saving…' : editing ? 'Save changes' : 'Save patient'}
                    </button>
                    <button className='creator-modal__close' type='button' aria-label='Close the editor' onClick={() => setDraft(null)}>
                      <Icon name='close' size='sm' />
                    </button>
                  </div>
                </div>
                <p className='editor__hint'>
                  Drag from a demographic to a case. Cases the demographic cannot have fade out. Then drag from the new row on the case to a
                  personality.
                </p>
                <Board board={board} draft={draft} savedCode={editing?.code ?? null} actions={actions} onChange={setDraft} />
              </section>
            )}
          </>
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
            toast(`"${made.title}" added.`);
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
