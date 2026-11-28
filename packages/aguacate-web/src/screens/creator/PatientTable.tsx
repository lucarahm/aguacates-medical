import { useEffect, useMemo, useRef, useState } from 'react';

import { Icon } from '@/components/Icon';
import { Segmented } from '@/components/Segmented';
import { avatarUrl } from '@/lib/avatar';
import { BLOCK_LABEL } from '@/lib/labels';

import type { Block, CreatorBoard, Patient } from '@aguacate/shared';

export interface PatientRow {
  patient: Patient;
  code: string;
  person: string;
  personMeta: string;
  caseTitle: string;
  diagnosis: string;
  block: Block;
  personality: string;
  createdAt: string;
}

type SortKey = 'code' | 'person' | 'caseTitle' | 'personality' | 'block' | 'createdAt';
type BlockFilter = Block | 'all';

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'code', label: 'Code' },
  { key: 'person', label: 'Demographic' },
  { key: 'caseTitle', label: 'Case' },
  { key: 'block', label: 'Block' },
  { key: 'personality', label: 'Personality' },
  { key: 'createdAt', label: 'Created' },
];

const SEX_SHORT = { female: 'F', male: 'M' } as const;

export const patientRows = (board: CreatorBoard): PatientRow[] =>
  board.patients.flatMap((patient) => {
    const person = board.demographics.find((d) => d.id === patient.demographicId);
    const item = board.cases.find((c) => c.id === patient.caseId);
    const mask = board.masks.find((m) => m.id === patient.maskId);
    if (!person || !item || !mask) {
      return [];
    }
    return [
      {
        patient,
        code: patient.code,
        person: person.name,
        personMeta: `${person.age} · ${SEX_SHORT[person.sex]} · ${person.job}`,
        caseTitle: item.title,
        diagnosis: item.diagnosisName,
        block: item.block,
        personality: mask.name,
        createdAt: patient.createdAt,
      },
    ];
  });

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });

export interface PatientTableProps {
  board: CreatorBoard;
  editingId: string | null;
  /** The patient saved last. It stays on top and highlighted, whatever the sort and filters say. */
  recentId: string | null;
  onEdit: (patient: Patient) => void;
  onShare: (code: string) => void;
  onRemove: (patient: Patient) => void;
  onNew: () => void;
}

export const PatientTable = ({ board, editingId, recentId, onEdit, onShare, onRemove, onNew }: PatientTableProps) => {
  const [query, setQuery] = useState('');
  const [block, setBlock] = useState<BlockFilter>('all');
  const [personality, setPersonality] = useState('all');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'createdAt', dir: -1 });

  const all = useMemo(() => patientRows(board), [board]);
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return all
      .filter((r) => block === 'all' || r.block === block)
      .filter((r) => personality === 'all' || r.patient.maskId === personality)
      .filter(
        (r) =>
          !needle ||
          [r.code, r.person, r.personMeta, r.caseTitle, r.diagnosis, r.personality, BLOCK_LABEL[r.block]].some((v) =>
            v.toLowerCase().includes(needle),
          ),
      )
      .toSorted((a, b) => a[sort.key].localeCompare(b[sort.key]) * sort.dir);
  }, [all, query, block, personality, sort]);
  const recent = all.find((r) => r.patient.id === recentId);
  const shown = recent ? [recent, ...rows.filter((r) => r !== recent)] : rows;

  const scroller = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (recentId) {
      scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });
      section.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [recentId]);

  const sortBy = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  return (
    <section ref={section} className='ptable glass glass--frost' aria-labelledby='ptable-title'>
      <div className='ptable__bar'>
        <h2 className='ptable__title' id='ptable-title'>
          Patients <span>{all.length}</span>
        </h2>
        <button className='btn btn--primary' type='button' onClick={onNew}>
          <Icon name='plus' size='sm' />
          New patient
        </button>
      </div>
      <div className='ptable__tools'>
        <label className='ptable__search'>
          <span className='sr-only'>Search patients</span>
          <input
            className='input'
            type='search'
            placeholder='Search code, name, case, diagnosis, block, personality'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Segmented
          name='block-filter'
          label='Block'
          value={block}
          onChange={setBlock}
          options={[
            { value: 'all', label: 'All blocks' },
            { value: 'emergency', label: BLOCK_LABEL.emergency },
            { value: 'urology', label: BLOCK_LABEL.urology },
          ]}
        />
        <span className='select-wrap ptable__mask'>
          <select className='input' aria-label='Personality' value={personality} onChange={(e) => setPersonality(e.target.value)}>
            <option value='all'>All personalities</option>
            {board.masks.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <Icon name='chevDown' size='sm' />
        </span>
      </div>
      <div ref={scroller} className='ptable__scroll'>
        <table className='ptable__table'>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.key} scope='col' aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                  <button type='button' className='ptable__sort' onClick={() => sortBy(c.key)}>
                    {c.label}
                    <Icon
                      name='chevDown'
                      size='xs'
                      className={`ptable__arrow ${sort.key === c.key ? 'is-on' : ''} ${sort.key === c.key && sort.dir === 1 ? 'is-up' : ''}`}
                    />
                  </button>
                </th>
              ))}
              <th scope='col'>
                <span className='sr-only'>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.patient.id} className={`${r.patient.id === editingId ? 'is-editing' : ''} ${r === recent ? 'is-recent' : ''}`}>
                <td className='ptable__code'>
                  {r.code}
                  {r === recent && <span className='ptable__saved'>Saved</span>}
                </td>
                <td aria-label={`${r.person}, ${r.personMeta}`}>
                  <span className='ptable__person'>
                    <img src={avatarUrl(r.person)} alt='' width={22} height={22} loading='lazy' />
                    <span>
                      <strong>{r.person}</strong>
                      <small>{r.personMeta}</small>
                    </span>
                  </span>
                </td>
                <td>
                  <strong className='ptable__case'>{r.caseTitle}</strong>
                  <small>{r.diagnosis}</small>
                </td>
                <td>
                  <span className={`cnode__block cnode__block--${r.block}`}>{BLOCK_LABEL[r.block]}</span>
                </td>
                <td>{r.personality}</td>
                <td className='ptable__date'>{dateLabel(r.createdAt)}</td>
                <td className='ptable__actions'>
                  <button type='button' className='ptable__action' onClick={() => onEdit(r.patient)}>
                    Edit
                  </button>
                  <button type='button' className='ptable__action' onClick={() => onShare(r.code)}>
                    Copy link
                  </button>
                  <button
                    type='button'
                    className='ptable__action ptable__action--icon'
                    aria-label={`Remove patient ${r.code}`}
                    onClick={() => onRemove(r.patient)}>
                    <Icon name='close' size='xs' />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className='ptable__empty'>
            {all.length === 0 ? 'No patients yet. Start with New patient.' : 'No patient matches the search and filters.'}
          </p>
        )}
      </div>
    </section>
  );
};
