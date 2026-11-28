import { useMemo, useState, type FormEvent } from 'react';

import { navigate } from '@/app/router';
import { Icon, type IconName } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { Menu, MenuBar, MenuGroup, MenuItem, MenuSeparator } from '@/components/Menu';
import { useToast } from '@/components/Toast';
import { BLOCK_DESCRIPTION, BLOCK_LABEL, LEVEL_LABEL, MODE_LABEL, stationLine, type StationChoice } from '@/lib/labels';
import { initialOf, type Student } from '@/lib/student';

import type { Block, Level, Mode } from '@aguacate/shared';

import { DashBackdrop } from './DashBackdrop';
import { boardRows, LAST_SESSION, type BoardRow, type Period, type Result } from './scoreboard';

import './select.css';

export interface SelectScreenProps {
  student: Student;
  onStart: (choice: StationChoice) => void;
  onSignOut: () => void;
}

const BLOCKS: { value: Block; icon: IconName }[] = [
  { value: 'emergency', icon: 'ecg' },
  { value: 'urology', icon: 'flask' },
];
const LEVELS: Level[] = ['easy', 'medium', 'hard'];
const MODES: Mode[] = ['practice', 'test'];
const PERIOD_LABEL: Record<Period, string> = { week: 'This week', month: 'This month', all: 'All time' };
const RESULT_TEXT: Record<Result, string> = { pass: 'pass', borderline: 'borderline', fail: 'fail', none: 'no result' };
const MODE_NOTE: Record<Mode, string> = {
  practice: 'Soft timer that you can pause and extend. Live transcript and hints are available.',
  test: 'Hard difficulty only. The session stops at 8 minutes. No transcript and no hints.',
};

const Row = ({ row, as: Tag = 'li' }: { row: BoardRow; as?: 'li' | 'div' }) => {
  const said = row.results
    .filter((r) => r !== 'none')
    .map((r) => RESULT_TEXT[r])
    .join(', ');
  return (
    <Tag className={`board-row ${row.rank <= 3 ? 'is-top' : ''} ${row.isYou ? 'is-you' : ''}`}>
      <span className='board-row__rank'>{row.rank}</span>
      <span className='board-row__who'>
        <span className='avatar-initial' aria-hidden='true'>
          {initialOf(row.name)}
        </span>
        <span className='board-row__name'>{row.isYou ? `${row.name} (you)` : row.name}</span>
      </span>
      <span className='board-row__num board-row__tests'>
        {row.tests}
        <span className='sr-only'> test sessions</span>
      </span>
      <span className='board-row__num board-row__passed'>
        {row.passed}
        <span className='sr-only'> stations passed</span>
      </span>
      <span className='strip' role='img' aria-label={`Last results: ${said || 'none'}`}>
        {row.results.map((r, i) => (
          // oxlint-disable-next-line react/no-array-index-key
          <i key={i} className={`band ${r === 'none' ? '' : `band--${r}`}`} />
        ))}
      </span>
    </Tag>
  );
};

export const SelectScreen = ({ student, onStart, onSignOut }: SelectScreenProps) => {
  const toast = useToast();
  const [tab, setTab] = useState<'start' | 'board'>('start');
  const [showBoard, setShowBoard] = useState(true);
  const [period, setPeriod] = useState<Period>('week');
  const [block, setBlock] = useState<Block>('urology');
  const [mode, setMode] = useState<Mode>('practice');
  const [practiceLevel, setPracticeLevel] = useState<Level>('medium');
  const level: Level = mode === 'test' ? 'hard' : practiceLevel;

  const rows = useMemo(() => boardRows(period, student.displayName), [period, student.displayName]);
  const you = rows.find((r) => r.isYou);

  const start = (event?: FormEvent) => {
    event?.preventDefault();
    onStart({ block, level, mode });
  };

  return (
    <div className='screen dash-screen'>
      <DashBackdrop />

      <MenuBar label='Dashboard menu bar'>
        <span className='menubar__brand'>
          <Logo className='menubar__logo' />
          CATE AI
        </span>
        <Menu label='Session'>
          <MenuItem onSelect={() => start()}>Start session</MenuItem>
          <MenuItem onSelect={() => navigate({ name: 'history' })}>History…</MenuItem>
        </Menu>
        <Menu label='View' className='menubar__optional'>
          <MenuItem checked={showBoard} onSelect={() => setShowBoard((v) => !v)}>
            Scoreboard
          </MenuItem>
        </Menu>
        <Menu label='Help' className='menubar__optional'>
          <MenuItem onSelect={() => toast('Practice: soft timer, transcript and hints. Test: Hard only, hard stop at 8 minutes.')}>
            Practice and test mode
          </MenuItem>
          <MenuItem onSelect={() => toast('Ranked by passed test stations. Practice sessions do not count. No scores are shown.')}>
            How the scoreboard works
          </MenuItem>
        </Menu>
        <div className='menubar__end'>
          <Menu
            align='right'
            triggerClassName='menu__trigger user'
            ariaLabel={`Account: ${student.displayName}`}
            label={
              <>
                <span className='user__avatar' aria-hidden='true'>
                  {initialOf(student.displayName)}
                </span>
                <span className='user__name'>{student.displayName}</span>
                <Icon name='chevDown' size='xs' />
              </>
            }>
            <MenuItem onSelect={() => navigate({ name: 'history' })}>History…</MenuItem>
            <MenuSeparator />
            <MenuItem onSelect={onSignOut}>Sign out</MenuItem>
          </Menu>
        </div>
      </MenuBar>

      <main className={`dash ${showBoard ? '' : 'is-solo'}`} data-tab={tab}>
        <div className='dash__head'>
          <Logo className='dash__logo' />
          <div>
            <p className='dash__team'>Aguacate Medical</p>
            <h1 className='dash__title'>CATE AI</h1>
          </div>
          {you && (
            <p className='dash__stats'>
              <span>
                <b>{you.tests}</b> test sessions
              </span>
              <span>
                <b>{you.passed}</b> passed
              </span>
              <span>
                Rank <b>{you.rank}</b>
              </span>
            </p>
          )}
        </div>

        {showBoard && (
          <div className='tabs glass glass--frost' role='tablist' aria-label='Dashboard'>
            {(['start', 'board'] as const).map((t) => (
              <button
                key={t}
                className='tabs__tab'
                type='button'
                role='tab'
                aria-selected={tab === t}
                aria-controls={`win-${t}`}
                onClick={() => setTab(t)}>
                {t === 'start' ? 'New session' : 'Scoreboard'}
              </button>
            ))}
          </div>
        )}

        {showBoard && (
          <section className='pane pane--board glass glass--frost' id='win-board' aria-labelledby='t-board'>
            <div className='pane__bar'>
              <h2 className='pane__title' id='t-board'>
                Scoreboard
              </h2>
              <MenuGroup>
                <Menu
                  align='right'
                  triggerClassName='pick'
                  ariaLabel={`Period: ${PERIOD_LABEL[period]}`}
                  label={
                    <>
                      <span>{PERIOD_LABEL[period]}</span>
                      <Icon name='chevDown' size='xs' />
                    </>
                  }>
                  {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
                    <MenuItem key={p} radio checked={period === p} onSelect={() => setPeriod(p)}>
                      {PERIOD_LABEL[p]}
                    </MenuItem>
                  ))}
                </Menu>
              </MenuGroup>
            </div>
            <p className='board__scope'>
              <Icon name='lock' size='xs' />
              Test mode only. Practice sessions do not count.
            </p>
            <div className='board__head board-row' aria-hidden='true'>
              <span>#</span>
              <span>Student</span>
              <span className='board-row__num board-row__tests'>Tests</span>
              <span className='board-row__num'>Passed</span>
              <span>Last 8</span>
            </div>
            <ol className='board' aria-label='Students ranked by passed test stations'>
              {rows.map((row) => (
                <Row key={row.key} row={row} />
              ))}
            </ol>
            {you && (
              <div className='board__you'>
                <Row row={you} as='div' />
              </div>
            )}
            <p className='pane__foot legend'>
              <span>
                <i className='band band--pass' />
                Pass
              </span>
              <span>
                <i className='band band--borderline' />
                Borderline
              </span>
              <span>
                <i className='band band--fail' />
                Fail
              </span>
            </p>
          </section>
        )}

        <section className='pane pane--start glass glass--frost' id='win-start' aria-labelledby='t-start'>
          <div className='pane__bar'>
            <h2 className='pane__title' id='t-start'>
              New session
            </h2>
          </div>
          <form className='start' onSubmit={start}>
            <fieldset className='field-group'>
              <legend className='label'>Block</legend>
              <div className='blocks'>
                {BLOCKS.map((b) => (
                  <label key={b.value} className='block-card'>
                    <input type='radio' name='block' value={b.value} checked={block === b.value} onChange={() => setBlock(b.value)} />
                    <span className='block-card__icon'>
                      <Icon name={b.icon} />
                    </span>
                    <span className='block-card__name'>{BLOCK_LABEL[b.value]}</span>
                    <span className='block-card__desc'>{BLOCK_DESCRIPTION[b.value]}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className='field-group'>
              <legend className='label'>Mode</legend>
              <div className='seg' role='radiogroup' aria-label='Mode'>
                {MODES.map((m) => (
                  <label key={m}>
                    <input type='radio' name='mode' value={m} checked={mode === m} onChange={() => setMode(m)} />
                    <span>{MODE_LABEL[m]}</span>
                  </label>
                ))}
              </div>
              <p className='hint-text'>{MODE_NOTE[mode]}</p>
            </fieldset>

            <fieldset className='field-group'>
              <legend className='label'>Difficulty</legend>
              <div className='seg' role='radiogroup' aria-label='Difficulty'>
                {LEVELS.map((l) => (
                  <label key={l}>
                    <input
                      type='radio'
                      name='level'
                      value={l}
                      checked={level === l}
                      disabled={mode === 'test' && l !== 'hard'}
                      onChange={() => setPracticeLevel(l)}
                    />
                    <span>{LEVEL_LABEL[l]}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <dl className='summary'>
              <div>
                <dt>Time limit</dt>
                <dd>8 minutes</dd>
              </div>
              <div>
                <dt>Patient</dt>
                <dd>Random case and mask</dd>
              </div>
              <div>
                <dt>Scoreboard</dt>
                <dd>{mode === 'test' ? 'Counts' : 'Does not count'}</dd>
              </div>
            </dl>

            <button className='btn btn--primary btn--wide btn--lg' type='submit'>
              Start session
              <Icon name='arrowRight' size='sm' />
            </button>
            <p className='start__last'>
              Last: {stationLine(LAST_SESSION)} <span className={`tag tag--${LAST_SESSION.band}`}>Borderline</span>
            </p>
          </form>
        </section>
      </main>
    </div>
  );
};
