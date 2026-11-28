import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';

import { navigate } from '@/app/router';
import { ChoiceTiles } from '@/components/ChoiceTiles';
import { DashBackdrop } from '@/components/DashBackdrop';
import { Field, Toggle } from '@/components/Field';
import { Icon, type IconName } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { Menu, MenuBar, MenuGroup, MenuItem, MenuSeparator } from '@/components/Menu';
import { Segmented } from '@/components/Segmented';
import { useToast } from '@/components/Toast';
import { avatarUrl } from '@/lib/avatar';
import {
  BLOCK_DESCRIPTION,
  BLOCK_LABEL,
  FEEDBACK_FOCUS_LABEL,
  LEVEL_LABEL,
  MODE_LABEL,
  TEST_TIME_LIMIT_SEC,
  type FeedbackFocus,
  type StationChoice,
} from '@/lib/labels';
import { readSubtitlesPreference, writeSubtitlesPreference } from '@/lib/subtitles';
import { useVoiceCredits } from '@/lib/voiceCredits';
import { preloadScene } from '@/scene';

import { countsForScoreboard, OVERALL_WEIGHTS, type Block, type Level, type Mode } from '@aguacate/shared';

import type { Student } from '@/lib/student';

import { ANCHORS, useScoreboard, type BoardRow, type Period } from './scoreboard';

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
const TIME_LIMITS = [5, 8, 12].map((m) => ({ value: String(m * 60), label: `${m} min` }));
const CUSTOM_LIMIT = 'custom';
const CUSTOM_MIN_MINUTES = 1;
const CUSTOM_MAX_MINUTES = 60;
const MODES: Mode[] = ['practice', 'test'];
const pct = (weight: number) => `${Math.round(weight * 100)}%`;

const PERIOD_LABEL: Record<Period, string> = { week: 'This week', month: 'This month', all: 'All time' };
const fmt = (score: number) => score.toFixed(1);
const MODE_NOTE: Record<Mode, string> = {
  practice: 'A soft timer that you can pause and extend. Live transcript and hints are available.',
  test: 'Exam conditions, as in the real station. Test sessions count for the scoreboard.',
};

const FOCUS_TILES: { value: FeedbackFocus; label: string; icon: IconName }[] = [
  { value: 'all', label: 'All domains', icon: 'grid' },
  { value: 'history', label: 'History', icon: 'clipboard' },
  { value: 'communication', label: 'Communication', icon: 'chat' },
  { value: 'empathy', label: 'Empathy', icon: 'heart' },
  { value: 'reasoning', label: 'Reasoning', icon: 'bulb' },
];

const TUTORIAL_SEEN_KEY = 'cate-tutorial-seen';

/** The tutorial starts switched on until the student has started a first session on this device. */
const readTutorialSeen = () => {
  try {
    return localStorage.getItem(TUTORIAL_SEEN_KEY) === 'yes';
  } catch {
    return false;
  }
};

const markTutorialSeen = () => {
  try {
    localStorage.setItem(TUTORIAL_SEEN_KEY, 'yes');
  } catch {
    // Storage can be blocked; the tutorial then starts switched on again next time.
  }
};

const StudentAvatar = ({ name, className }: { name: string; className?: string }) => (
  <img className={`student-avatar ${className ?? ''}`} src={avatarUrl(name)} alt='' width={24} height={24} loading='lazy' decoding='async' />
);

const Row = ({ row, as: Tag = 'li' }: { row: BoardRow; as?: 'li' | 'div' }) => (
  <Tag className={`board-row ${row.rank <= 3 ? 'is-top' : ''} ${row.isYou ? 'is-you' : ''}`}>
    <span className='board-row__rank'>{row.rank}</span>
    <span className='board-row__who'>
      <StudentAvatar name={row.name} />
      <span className='board-row__name'>{row.isYou ? `${row.name} (you)` : row.name}</span>
    </span>
    {ANCHORS.map((a) => (
      <span key={a.key} className='board-row__score'>
        <span className='sr-only'>{a.label}: </span>
        {fmt(row.scores[a.key])}
        <span className='score-bar' aria-hidden='true'>
          <i style={{ width: `${row.scores[a.key] * 10}%` }} />
        </span>
      </span>
    ))}
    <span className='board-row__score board-row__overall'>
      <span className='sr-only'>Overall: </span>
      {fmt(row.metric)}
    </span>
  </Tag>
);

export const SelectScreen = ({ student, onStart, onSignOut }: SelectScreenProps) => {
  const toast = useToast();
  const [tab, setTab] = useState<'start' | 'board'>('start');
  const [showBoard, setShowBoard] = useState(true);
  const [period, setPeriod] = useState<Period>('week');
  const [block, setBlock] = useState<Block>('urology');
  const [mode, setMode] = useState<Mode>('practice');
  const [practiceLevel, setPracticeLevel] = useState<Level>('medium');
  const [tutorial, setTutorial] = useState(() => !readTutorialSeen());
  const [subtitles, setSubtitles] = useState(readSubtitlesPreference);
  const [practiceLimit, setPracticeLimit] = useState(String(TEST_TIME_LIMIT_SEC));
  const [customMinutes, setCustomMinutes] = useState('');
  const [focus, setFocus] = useState<FeedbackFocus>('all');
  const [code, setCode] = useState('');
  const hasCode = code.length === 8;
  const customLimitSec =
    customMinutes === ''
      ? TEST_TIME_LIMIT_SEC
      : Math.min(CUSTOM_MAX_MINUTES, Math.max(CUSTOM_MIN_MINUTES, Math.round(Number(customMinutes) || CUSTOM_MIN_MINUTES))) * 60;
  const practiceLimitSec = practiceLimit === CUSTOM_LIMIT ? customLimitSec : Number(practiceLimit);
  const timeLimitSec = mode === 'test' ? TEST_TIME_LIMIT_SEC : practiceLimitSec;
  const level: Level = mode === 'test' ? 'hard' : practiceLevel;

  // Warm the 3D room while the student picks a station, so the briefing and the live screen open without a load.
  useEffect(() => {
    const id = window.setTimeout(() => preloadScene(), 1200);
    return () => window.clearTimeout(id);
  }, []);

  const credits = useVoiceCredits();
  const creditsNote = credits.empty
    ? `The voice credits are used up${credits.resetsAt ? ` until ${new Date(credits.resetsAt).toLocaleDateString()}` : ''}. Sessions cannot start.`
    : null;
  const board = useScoreboard(period, student.id);
  const rows = board.status === 'ready' ? board.rows : [];
  const you = rows.find((r) => r.isYou);

  const start = (event?: FormEvent) => {
    event?.preventDefault();
    if (creditsNote) {
      toast(creditsNote);
      return;
    }
    markTutorialSeen();
    onStart({ block, level, mode, tutorial, subtitles: mode === 'practice' && subtitles, timeLimitSec, feedbackFocus: focus });
  };

  /** A code always starts in practice mode: the student may know the patient, so it never counts for the scoreboard. */
  const startCode = (event: FormEvent) => {
    event.preventDefault();
    if (!hasCode) {
      toast('A patient code has 8 digits.');
      return;
    }
    if (creditsNote) {
      toast(creditsNote);
      return;
    }
    markTutorialSeen();
    onStart({ block, level: practiceLevel, mode: 'practice', tutorial, subtitles, timeLimitSec: practiceLimitSec, feedbackFocus: focus, code });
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
          <MenuItem onSelect={() => start()} disabled={credits.empty}>
            Start session
          </MenuItem>
          <MenuItem onSelect={() => navigate({ name: 'history' })}>History…</MenuItem>
        </Menu>
        <Menu label='View' className='menubar__optional'>
          <MenuItem checked={showBoard} onSelect={() => setShowBoard((v) => !v)}>
            Scoreboard
          </MenuItem>
        </Menu>
        {student.role === 'creator' && (
          <Menu label='Settings'>
            <MenuItem onSelect={() => navigate({ name: 'creator' })}>Patient creator…</MenuItem>
          </Menu>
        )}
        <Menu label='Help' className='menubar__optional'>
          <MenuItem onSelect={() => toast('Practice: soft timer, transcript and hints. Test: Hard only, hard stop at 8 minutes.')}>
            Practice and test mode
          </MenuItem>
          <MenuItem
            onSelect={() =>
              toast(
                'Average test scores over the chosen period. Ranked by the weighted mean of history, communication, empathy and clinical reasoning.',
              )
            }>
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
                <StudentAvatar name={student.displayName} className='user__avatar' />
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
                Rank <b>{you.rank}</b>
              </span>
            </p>
          )}
        </div>

        {showBoard && (
          <div
            className='tabs glass glass--frost'
            role='tablist'
            aria-label='Dashboard'
            style={{ '--count': 2, '--index': tab === 'start' ? 0 : 1 } as CSSProperties}>
            <span className='seg__thumb' aria-hidden='true' />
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
              {ANCHORS.map((a) => (
                <span key={a.key} className='board-row__score' title={a.label}>
                  <span className='anchor-label anchor-label--long'>{a.label}</span>
                  <span className='anchor-label anchor-label--short'>{a.short}</span>
                </span>
              ))}
              <span className='board-row__score board-row__overall' title='Weighted mean of the four domains'>
                Overall
              </span>
            </div>
            {rows.length > 0 ? (
              <ol className='board' aria-label='Students ranked by their weighted result in history, communication, empathy and clinical reasoning'>
                {rows.map((row) => (
                  <Row key={row.key} row={row} />
                ))}
              </ol>
            ) : (
              <p className='board__empty' role='status'>
                {board.status === 'loading'
                  ? 'Loading the scoreboard…'
                  : board.status === 'failed'
                    ? 'The scoreboard could not be loaded.'
                    : `No graded test sessions ${period === 'all' ? 'yet' : `in ${PERIOD_LABEL[period].toLowerCase()}`}.`}
              </p>
            )}
            {you && (
              <div className='board__you'>
                <Row row={you} as='div' />
              </div>
            )}
            <p className='pane__foot'>
              Average score per domain, 0 to 10, over {PERIOD_LABEL[period].toLowerCase()}. Overall weights history {pct(OVERALL_WEIGHTS.history)},
              communication {pct(OVERALL_WEIGHTS.communication)}, empathy {pct(OVERALL_WEIGHTS.empathy)} and clinical reasoning{' '}
              {pct(OVERALL_WEIGHTS.reasoning)}.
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
            <Field id='f-mode' label='Mode' hint={MODE_NOTE[mode]}>
              <Segmented
                name='mode'
                label='Mode'
                describedBy='f-mode-hint'
                value={mode}
                onChange={setMode}
                options={MODES.map((m) => ({ value: m, label: MODE_LABEL[m] }))}
              />
            </Field>

            <Field id='f-block' label='Block'>
              <Segmented
                name='block'
                label='Block'
                value={block}
                onChange={setBlock}
                options={BLOCKS.map((b) => ({ value: b.value, label: BLOCK_LABEL[b.value], icon: b.icon, description: BLOCK_DESCRIPTION[b.value] }))}
              />
            </Field>

            {mode === 'practice' ? (
              <>
                <Field id='f-level' label='Difficulty'>
                  <Segmented
                    name='level'
                    label='Difficulty'
                    value={practiceLevel}
                    onChange={setPracticeLevel}
                    options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
                  />
                </Field>
                <Field id='f-time' label='Time limit'>
                  <Segmented
                    name='time'
                    label='Time limit'
                    value={practiceLimit}
                    onChange={setPracticeLimit}
                    options={[
                      ...TIME_LIMITS,
                      {
                        value: CUSTOM_LIMIT,
                        label: 'Custom time limit',
                        content: (
                          <span className='seg__custom'>
                            <input
                              type='number'
                              inputMode='numeric'
                              min={CUSTOM_MIN_MINUTES}
                              max={CUSTOM_MAX_MINUTES}
                              step={1}
                              aria-label='Custom time limit in minutes'
                              placeholder='XX'
                              value={customMinutes}
                              onFocus={() => setPracticeLimit(CUSTOM_LIMIT)}
                              onChange={(e) => setCustomMinutes(e.target.value)}
                              onBlur={() => customMinutes !== '' && setCustomMinutes(String(customLimitSec / 60))}
                            />
                            min
                          </span>
                        ),
                      },
                    ]}
                  />
                </Field>
              </>
            ) : (
              <Field id='f-exam' label='Conditions'>
                <p className='start-exam'>
                  <Icon name='lock' size='xs' />
                  Hard · 8 minutes · no transcript, hints or subtitles
                </p>
              </Field>
            )}

            <details className='start-options'>
              <summary className='start-options__summary'>
                <span className='start-field__label'>Options</span>
                <span className='start-options__values'>
                  {FEEDBACK_FOCUS_LABEL[focus]} · Tutorial {tutorial ? 'on' : 'off'}
                  {mode === 'practice' ? ` · Subtitles ${subtitles ? 'on' : 'off'}` : ''}
                </span>
                <Icon name='chevDown' size='sm' />
              </summary>
              <div className='start-options__body'>
                <Field id='f-focus' label='Feedback focus' hint='The feedback explains this domain in more depth. The grading does not change.'>
                  <ChoiceTiles
                    name='focus'
                    label='Feedback focus'
                    describedBy='f-focus-hint'
                    value={focus}
                    onChange={setFocus}
                    options={FOCUS_TILES}
                  />
                </Field>
                <div className='start-toggles'>
                  <Toggle label='Tutorial' hint='A short tour of the controls before the timer starts.' checked={tutorial} onChange={setTutorial} />
                  <Toggle
                    label='Subtitles'
                    hint={mode === 'test' ? 'Not available in test mode.' : "The patient's words while they speak."}
                    checked={mode === 'practice' && subtitles}
                    disabled={mode === 'test'}
                    onChange={(on) => {
                      setSubtitles(on);
                      writeSubtitlesPreference(on);
                    }}
                  />
                </div>
              </div>
            </details>

            <div className='start__station'>
              <p className='start__station-line'>
                {BLOCK_LABEL[block]} · {LEVEL_LABEL[level]} · {MODE_LABEL[mode]} · {timeLimitSec / 60} min
              </p>
              <p className='hint-text'>
                A random patient from this block.{' '}
                {countsForScoreboard({ mode, viaCode: false }) ? 'Counts for the scoreboard.' : 'Does not count for the scoreboard.'} You check the
                microphone before the patient enters.
              </p>
            </div>

            <div className='start__go'>
              <button
                className='btn btn--primary btn--wide btn--lg'
                type='submit'
                disabled={credits.empty}
                aria-describedby={creditsNote ? 'start-credits' : undefined}>
                Start session
                <Icon name='arrowRight' size='sm' />
              </button>
              {creditsNote && (
                <p className='error-text' id='start-credits' role='status'>
                  {creditsNote}
                </p>
              )}
            </div>
          </form>

          <form className='code-start' onSubmit={startCode} aria-labelledby='code-start-title'>
            <span className='code-start__icon' aria-hidden='true'>
              <Icon name='keys' size='sm' />
            </span>
            <div className='code-start__text'>
              <h3 className='code-start__title' id='code-start-title'>
                Start a specific patient
              </h3>
              <p className='hint-text' id='code-start-hint'>
                Enter the 8-digit code from your teacher. Practice mode, any block. Does not count for the scoreboard.
              </p>
            </div>
            <input
              className='input code-start__input'
              inputMode='numeric'
              autoComplete='off'
              placeholder='00000000'
              aria-label='Patient code'
              aria-describedby='code-start-hint'
              aria-invalid={code.length > 0 && !hasCode}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
            />
            <button className='btn code-start__go' type='submit' disabled={!hasCode || credits.empty}>
              Start
              <Icon name='arrowRight' size='sm' />
            </button>
          </form>
        </section>
      </main>
    </div>
  );
};
