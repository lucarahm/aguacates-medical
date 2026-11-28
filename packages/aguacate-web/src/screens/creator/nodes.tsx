import { BaseEdge, EdgeLabelRenderer, getBezierPath, Handle, Position, useUpdateNodeInternals, type EdgeProps, type NodeProps } from '@xyflow/react';
import { createContext, useContext, useEffect } from 'react';

import { Icon, type IconName } from '@/components/Icon';
import { avatarUrl } from '@/lib/avatar';
import { BLOCK_LABEL } from '@/lib/labels';

import type { Eligibility } from '@aguacate/shared';

import {
  rowHandle,
  type AddNode,
  type CaseNode,
  type Column,
  type DemographicNode,
  type Filters,
  type HeaderNode,
  type LinkEdge,
  type MaskNode,
  type PatientEdge,
} from './graph';

export interface BoardActions {
  add: (column: Column) => void;
  /** Takes the demographic off the case in the editor. */
  unlinkDemographic: () => void;
  /** Takes the personality off the combination in the editor. */
  unlinkMask: () => void;
  filters: Filters;
  setFilter: (column: Column, query: string) => void;
}

export const BoardActionsContext = createContext<BoardActions | null>(null);

const useActions = () => {
  const actions = useContext(BoardActionsContext);
  if (!actions) {
    throw new Error('board nodes need BoardActionsContext');
  }
  return actions;
};

const COLUMN: Record<Column, { title: string; hint: string; add: string; icon: IconName; search: string }> = {
  demographics: { title: 'Demographics', hint: 'Who the patient is', add: 'New demographic', icon: 'person', search: 'Name, age, sex, job, country' },
  cases: { title: 'Cases', hint: 'What the patient has', add: 'New case', icon: 'clipboard', search: 'Title, diagnosis, block' },
  masks: { title: 'Personalities', hint: 'How the patient behaves', add: 'New personality', icon: 'chat', search: 'Name, tone, pace' },
};

const SEX_SHORT = { female: 'F', male: 'M' } as const;

export const eligibilityLabel = ({ sexes, minAge, maxAge }: Eligibility): string => {
  const who = sexes.length === 2 ? 'Any sex' : sexes[0] === 'male' ? 'Male only' : 'Female only';
  const ages =
    minAge === null && maxAge === null
      ? 'any age'
      : minAge !== null && maxAge !== null
        ? `${minAge}–${maxAge}`
        : minAge !== null
          ? `${minAge}+`
          : `up to ${maxAge}`;
  return `${who} · ${ages}`;
};

export const HeaderCard = ({ data }: NodeProps<HeaderNode>) => {
  const { filters, setFilter } = useActions();
  const column = COLUMN[data.column];
  return (
    <div className='cnode-head'>
      <div className='cnode-head__row'>
        <span className='cnode-head__icon'>
          <Icon name={column.icon} size='sm' />
        </span>
        <span>
          <strong>{column.title}</strong>
          <small>{column.hint}</small>
        </span>
        <span className='cnode-head__count'>{data.shown === data.total ? data.total : `${data.shown} of ${data.total}`}</span>
      </div>
      <label className='cnode-head__search nodrag nopan nowheel'>
        <span className='sr-only'>Search {column.title.toLowerCase()}</span>
        <input
          className='input'
          type='search'
          placeholder={column.search}
          value={filters[data.column]}
          onChange={(e) => setFilter(data.column, e.target.value)}
        />
      </label>
    </div>
  );
};

export const AddCard = ({ data }: NodeProps<AddNode>) => {
  const { add } = useActions();
  return (
    <button type='button' className='cnode-add nodrag nopan' onClick={() => add(data.column)}>
      <Icon name='plus' size='sm' />
      {COLUMN[data.column].add}
    </button>
  );
};

export const DemographicCard = ({ data }: NodeProps<DemographicNode>) => {
  const { name, age, sex, job, country } = data.demographic;
  return (
    <div className={`cnode cnode--person glass glass--frost ${data.dim ? 'is-dim' : ''} ${data.active ? 'is-active' : ''}`}>
      <img className='cnode__avatar' src={avatarUrl(name)} alt='' width={32} height={32} loading='lazy' />
      <span className='cnode__text'>
        <strong>{name}</strong>
        <small>
          {age} · {SEX_SHORT[sex]} · {job} · {country}
        </small>
      </span>
      <Handle type='source' position={Position.Right} id='out' className='chandle' />
    </div>
  );
};

export const CaseCard = ({ id, data }: NodeProps<CaseNode>) => {
  const { unlinkDemographic } = useActions();
  const update = useUpdateNodeInternals();
  const handles = data.rows.map((r) => r.demographic.id).join(',');
  // Row handles appear and disappear at runtime; React Flow must measure them again.
  useEffect(() => update(id), [id, handles, update]);
  const { item } = data;
  return (
    <div className={`cnode cnode--case glass glass--frost ${data.dim ? 'is-dim' : ''} ${data.active ? 'is-active' : ''}`}>
      <Handle type='target' position={Position.Left} id='in' className='chandle' />
      <div className='cnode-case__head'>
        <span className={`cnode__block cnode__block--${item.block}`}>{BLOCK_LABEL[item.block]}</span>
        <strong className='cnode-case__title'>{item.title}</strong>
        <small className='cnode-case__meta'>
          {item.diagnosisName} · {eligibilityLabel(item.eligibility)}
        </small>
      </div>
      {data.rows.length > 0 && (
        <ul className='cnode-case__rows'>
          {data.rows.map(({ demographic, linked }) => (
            <li key={demographic.id} className={`cnode-row ${linked ? '' : 'is-pending'}`}>
              <img src={avatarUrl(demographic.name)} alt='' width={18} height={18} loading='lazy' />
              <span className='cnode-row__name'>
                {demographic.name}, {demographic.age}
              </span>
              <span className='cnode-row__hint'>{linked ? 'Linked' : 'Drag to a personality'}</span>
              <button
                type='button'
                className='cnode-row__remove nodrag nopan'
                aria-label={`Remove ${demographic.name} from this case`}
                onClick={unlinkDemographic}>
                <Icon name='close' size='xs' />
              </button>
              <Handle type='source' position={Position.Right} id={rowHandle(demographic.id)} className='chandle chandle--row' />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const MaskCard = ({ data }: NodeProps<MaskNode>) => {
  const { name, difficulty, tone, verbosity } = data.mask;
  return (
    <div className={`cnode cnode--mask glass glass--frost ${data.active ? 'is-active' : ''}`}>
      <Handle type='target' position={Position.Left} id='in' className='chandle' />
      <span className='cnode__level' aria-label={`Difficulty ${difficulty}`}>
        {[1, 2, 3].map((n) => (
          <i key={n} className={n <= difficulty ? 'is-on' : ''} />
        ))}
      </span>
      <span className='cnode__text'>
        <strong>{name}</strong>
        <small>
          {tone} · {verbosity}
        </small>
      </span>
    </div>
  );
};

export const LinkLine = ({ id, ...props }: EdgeProps<LinkEdge>) => {
  const [path] = getBezierPath(props);
  return <BaseEdge id={id} path={path} className='cedge cedge--link' />;
};

export const PatientLine = ({ id, data, ...props }: EdgeProps<PatientEdge>) => {
  const { unlinkMask } = useActions();
  const [path, labelX, labelY] = getBezierPath(props);
  if (!data) {
    return null;
  }
  return (
    <>
      <BaseEdge id={id} path={path} className='cedge cedge--patient' />
      <EdgeLabelRenderer>
        <div className='cedge-code nodrag nopan' style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}>
          <span className={`cedge-code__label ${data.code ? '' : 'is-new'}`}>{data.code ?? 'Not saved'}</span>
          <button type='button' className='cedge-code__remove' aria-label='Take the personality off' onClick={unlinkMask}>
            <Icon name='close' size='xs' />
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
};

export const nodeTypes = { header: HeaderCard, add: AddCard, demographic: DemographicCard, case: CaseCard, mask: MaskCard };
export const edgeTypes = { link: LinkLine, patient: PatientLine };
