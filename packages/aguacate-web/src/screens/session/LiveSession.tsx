import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/Dialog';
import { Icon, type IconName } from '@/components/Icon';
import { Menu, MenuBar, MenuItem, MenuSeparator, SubMenu } from '@/components/Menu';
import { MicLevel } from '@/components/MicLevel';
import { reloadAction, useDismissToast, useToast } from '@/components/Toast';
import { BLOCK_LABEL, LEVEL_LABEL, MODE_LABEL, shortcut, stationLine, type StationChoice } from '@/lib/labels';
import { readNoiseGatePreference, writeNoiseGatePreference } from '@/lib/noiseGate';
import { noteStamp } from '@/lib/notes';
import { readSubtitlesPreference, writeSubtitlesPreference } from '@/lib/subtitles';
import { useMicrophone } from '@/lib/useMicrophone';
import { PatientScene } from '@/scene';

import type { EndReason, SessionRecord, Sex, StartSessionResponse } from '@aguacate/shared';

import { PatientAvatar, StudentAvatar } from './avatars';
import { DEMO_SCRIPTS } from './demo';
import { ExamPanel } from './ExamPanel';
import { FloatingWindow, type Point, type WindowState } from './FloatingWindow';
import { Tour, type TourStep } from './Tour';
import { useDemoSource, useRealSource, type LiveSource } from './useLiveSource';

import type { RequestedExam } from './examinations';

import './live.css';
import './stage.css';

type WinName = 'transcript' | 'station' | 'notes' | 'exams' | 'hint' | 'type' | 'mic' | 'keys';

export interface LiveSessionProps {
  choice: StationChoice;
  timeLimitSec: number;
  /** Null starts demo mode. */
  start: StartSessionResponse | null;
  onEnd: (reason: EndReason, record: SessionRecord | null) => void;
  /** The consultation ended and the patient starts to leave. Fires before `onEnd`, which waits for the walkout. */
  onConsultationEnd?: (record: SessionRecord) => void;
  /** The notetaker text, kept by the session flow so the report screen shows it too. */
  notes: string;
  onNotesChange: (notes: string) => void;
  /** The requested examination results and the points left, kept by the session flow so the report screen shows them too. */
  exams: RequestedExam[];
  examsLeft: number;
  onExamResult: (result: RequestedExam) => void;
}

interface LiveViewProps {
  choice: StationChoice;
  /** The patient's sex from the session start; it picks the character model. Unknown in demo mode. */
  sex?: Sex;
  timeLimitSec: number;
  session: LiveSource;
  touring: boolean;
  onTourDone: () => void;
  /** The consultation ended: the patient stands up and walks out before the report opens. */
  leaving: boolean;
  /** The patient was insulted and storms out. */
  angryExit: boolean;
  onLeft: () => void;
  /** The notetaker text, kept by the session flow so the report screen shows it too. */
  notes: string;
  onNotesChange: (notes: string) => void;
  /** Null in demo mode, which has no server session to examine. */
  sessionId: string | null;
  exams: RequestedExam[];
  examsLeft: number;
  onExamResult: (result: RequestedExam) => void;
}

/** The patient is seated after the entrance; this caps the wait if the scene loads slowly. */
const SEAT_TIMEOUT_MS = 15_000;
const EXTEND_SEC = 120;
const LEAVE_TIMEOUT_MS = 12_000;

const TITLES: Record<WinName, string> = {
  transcript: 'Transcript',
  station: 'Station card',
  notes: 'Notes',
  exams: 'Examinations',
  hint: 'Hint',
  type: 'Type instead',
  mic: 'Microphone',
  keys: 'Keyboard shortcuts',
};

const DOCK: { name: WinName; icon: IconName; practiceOnly: boolean }[] = [
  { name: 'station', icon: 'card', practiceOnly: false },
  { name: 'notes', icon: 'note', practiceOnly: false },
  { name: 'exams', icon: 'flask', practiceOnly: false },
  { name: 'transcript', icon: 'lines', practiceOnly: true },
  { name: 'hint', icon: 'bulb', practiceOnly: true },
  { name: 'type', icon: 'keys', practiceOnly: true },
];

const PRACTICE_ONLY = new Set<WinName>(['transcript', 'hint', 'type']);

/** Keys pressed with Alt (⌥). ⌘ and Ctrl shortcuts such as ⌘T or ⌘P belong to the browser and cannot all be intercepted. */
const WINDOW_KEYS: Record<string, WinName> = {
  KeyT: 'transcript',
  KeyH: 'hint',
  KeyI: 'station',
  KeyN: 'notes',
  KeyX: 'exams',
  KeyK: 'type',
  Slash: 'keys',
};

const TOUR_STEPS: TourStep[] = [
  {
    title: 'Before the patient enters',
    text: 'This short tour shows each control. The timer and the patient wait until you finish or skip it.',
  },
  {
    target: '.live__stage',
    title: 'The patient',
    text: 'The patient sits across the desk. Talk by voice, as with a real patient. The eyes on the visor show how the patient feels.',
  },
  {
    target: '.speaking',
    title: 'Who is talking',
    text: 'The indicator shows when the patient speaks and when the microphone hears you. The wave follows your voice.',
  },
  {
    target: '.live__mic',
    title: 'Microphone',
    text: 'The bars show your live input level. Click the icon to mute or unmute your microphone. The timer keeps running while you are muted.',
  },
  {
    target: '.timer',
    title: 'Timer',
    text: 'The timer turns orange in the last minute. In practice mode the buttons next to it pause the session and turn subtitles on or off.',
  },
  {
    target: '.dock',
    title: 'Your tools',
    text: 'Each icon opens a window: station card, notes, examinations, transcript, hint, type instead and microphone. Click an open window icon again to minimise it.',
  },
  {
    target: '[data-dock="transcript"]',
    title: 'Transcript',
    text: 'Opens live captions of the conversation. It starts hidden, so your attention stays on the patient. Test mode has no transcript.',
  },
  {
    target: '.menubar [role="menuitem"]',
    title: 'Menus',
    text: 'The Session, View and Help menus hold every action and its keyboard shortcut.',
  },
  {
    target: '.live__end',
    title: 'Finish',
    text: 'Explain the likely problem and the next steps to the patient, then end the consultation here. You write a short report next.',
  },
];

const stamp = noteStamp;

const rectOf = (name: WinName) => {
  const el = document.querySelector<HTMLElement>(`.win--${name}`);
  return el && !el.hidden ? el.getBoundingClientRect() : null;
};

type HostProps = Omit<LiveViewProps, 'session'> & { onEnd: LiveSessionProps['onEnd'] };

const DemoLive = ({ start, ...props }: HostProps & { start: StartSessionResponse | null }) => {
  const session = useDemoSource({
    block: props.choice.block,
    mode: props.choice.mode,
    timeLimitSec: props.timeLimitSec,
    ready: !props.touring,
    onEnd: props.onEnd,
    briefing: start?.briefing,
  });
  return <LiveView {...props} session={session} />;
};

const RealLive = ({ start, onFailed, ...props }: HostProps & { start: StartSessionResponse; onFailed: () => void }) => {
  const session = useRealSource({
    block: props.choice.block,
    mode: props.choice.mode,
    timeLimitSec: props.timeLimitSec,
    ready: !props.touring,
    onEnd: props.onEnd,
    start,
    onFailed,
  });
  return <LiveView {...props} session={session} />;
};

export const LiveSession = ({
  choice,
  timeLimitSec,
  start,
  onEnd,
  onConsultationEnd,
  notes,
  onNotesChange,
  exams,
  examsLeft,
  onExamResult,
}: LiveSessionProps) => {
  const toast = useToast();
  const [touring, setTouring] = useState(Boolean(choice.tutorial));
  const [demo, setDemo] = useState(start === null);
  const [ended, setEnded] = useState<{ reason: EndReason; record: SessionRecord | null } | null>(null);
  const endedRef = useRef(ended);
  useEffect(() => {
    endedRef.current = ended;
  }, [ended]);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);
  const left = useCallback(() => {
    const done = endedRef.current;
    if (done) {
      endedRef.current = null;
      onEndRef.current(done.reason, done.record);
    }
  }, []);

  // The voice session is already closed; this only caps the walkout if the scene never reports it.
  useEffect(() => {
    if (!ended) {
      return;
    }
    const id = window.setTimeout(left, LEAVE_TIMEOUT_MS);
    return () => window.clearTimeout(id);
  }, [ended, left]);

  const host = {
    choice,
    sex: start?.sex,
    timeLimitSec,
    touring,
    onTourDone: () => setTouring(false),
    notes,
    onNotesChange,
    exams,
    examsLeft,
    onExamResult,
    leaving: ended !== null,
    angryExit: ended?.reason === 'walkout',
    onLeft: left,
    onEnd: (reason: EndReason, record: SessionRecord | null) => {
      if (endedRef.current) {
        return;
      }
      const done = { reason, record };
      endedRef.current = done;
      setEnded(done);
      if (record) {
        onConsultationEnd?.(record);
      }
    },
  };

  if (demo || !start) {
    return <DemoLive {...host} sessionId={null} start={start} />;
  }
  return (
    <RealLive
      {...host}
      sessionId={start.sessionId}
      start={start}
      onFailed={() => {
        setDemo(true);
        toast('The voice connection failed. Demo mode: the patient follows a script.', { tone: 'error', actions: [reloadAction] });
      }}
    />
  );
};

const LiveView = ({
  choice,
  sex,
  timeLimitSec,
  session,
  touring,
  onTourDone,
  leaving,
  angryExit,
  onLeft,
  notes,
  onNotesChange,
  sessionId,
  exams,
  examsLeft,
  onExamResult,
}: LiveViewProps) => {
  const toast = useToast();
  const practice = choice.mode === 'practice';
  const [ending, setEnding] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);
  // TODO: remove stub
  // The start response has no hint yet; the scripted hint matches the seeded case of each block.
  const hint = DEMO_SCRIPTS[choice.block].hint;
  const { scenePhase, onSeated, preview } = session;
  const realVoice = !session.demo;

  useEffect(() => {
    if (scenePhase !== 'entering') {
      return;
    }
    if (sceneFailed) {
      onSeated();
      return;
    }
    const id = window.setTimeout(onSeated, SEAT_TIMEOUT_MS);
    return () => window.clearTimeout(id);
  }, [scenePhase, sceneFailed, onSeated]);

  useEffect(() => {
    if (leaving && sceneFailed) {
      onLeft();
    }
  }, [leaving, sceneFailed, onLeft]);

  const [windows, setWindows] = useState<Record<WinName, WindowState>>({
    transcript: 'closed',
    station: practice ? 'closed' : 'open',
    notes: 'closed',
    exams: 'closed',
    hint: 'closed',
    type: 'closed',
    mic: 'closed',
    keys: 'closed',
  });
  const [order, setOrder] = useState<WinName[]>(practice ? [] : ['station']);
  const focused = order.findLast((name) => windows[name] === 'open') ?? null;

  const [subtitles, setSubtitles] = useState(() => practice && (choice.subtitles ?? readSubtitlesPreference()));
  const toggleSubtitles = useCallback(() => {
    setSubtitles((on) => {
      writeSubtitlesPreference(!on);
      return !on;
    });
  }, []);
  const [zoomManual, setZoomManual] = useState(false);
  const [autoZoom, setAutoZoom] = useState(true);
  const [pan, setPan] = useState(true);
  const [largeText, setLargeText] = useState(false);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [typed, setTyped] = useState('');
  const transcriptRef = useRef<HTMLOListElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [noiseGate, setNoiseGate] = useState(readNoiseGatePreference);
  const mic = useMicrophone({
    levelTarget: rootRef,
    auto: true,
    open: !session.muted && (realVoice ? !session.paused : !pushToTalk || spaceHeld),
    threshold: noiseGate,
  });
  const { setNoiseGate: applyNoiseGate } = session;
  useEffect(() => {
    applyNoiseGate?.(noiseGate);
    writeNoiseGatePreference(noiseGate);
  }, [noiseGate, applyNoiseGate]);
  const micOff = mic.status === 'denied' || mic.status === 'unsupported';

  useEffect(() => {
    if (!pushToTalk || realVoice) {
      return;
    }
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !typing(e)) {
        e.preventDefault();
        setSpaceHeld(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpaceHeld(false);
      }
    };
    const blur = () => setSpaceHeld(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [pushToTalk, realVoice]);

  const lastMinute = session.timeLeftSec < 60;
  const state = session.lost ? 'lost' : session.speaking === 'patient' ? 'patient' : lastMinute ? 'warning' : 'live';

  const dismissToast = useDismissToast();
  useEffect(() => {
    if (!session.lost || leaving) {
      return;
    }
    toast('The connection to the patient was lost.', {
      tone: 'error',
      id: 'voice-lost',
      actions: [{ label: 'End and keep progress', onClick: () => setEnding(true) }, reloadAction],
    });
    return () => dismissToast('voice-lost');
  }, [session.lost, leaving, toast, dismissToast]);
  const studentTalking = mic.talking && state !== 'patient' && state !== 'lost';

  const focus = useCallback((name: WinName) => setOrder((o) => [...o.filter((n) => n !== name), name]), []);
  const setWin = useCallback((name: WinName, value: WindowState) => setWindows((w) => ({ ...w, [name]: value })), []);
  const open = useCallback(
    (name: WinName) => {
      // Phones show one sheet at a time; the others go back to the dock.
      const phone = window.matchMedia('(max-width: 640px)').matches;
      setWindows((w) => {
        const next = { ...w, [name]: 'open' as const };
        if (phone) {
          for (const key of Object.keys(next) as WinName[]) {
            if (key !== name && next[key] === 'open') {
              next[key] = 'min';
            }
          }
        }
        return next;
      });
      focus(name);
    },
    [focus],
  );
  const toggle = useCallback(
    (name: WinName) => {
      if (!practice && PRACTICE_ONLY.has(name)) {
        return;
      }
      if (windows[name] !== 'open') {
        open(name);
      } else if (focused === name) {
        setWin(name, 'min');
      } else {
        focus(name);
      }
    },
    [practice, windows, focused, open, setWin, focus],
  );
  const viewToggle = (name: WinName) => (windows[name] === 'open' ? setWin(name, 'closed') : open(name));
  const hideAll = useCallback(
    () => setWindows((w) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v === 'open' ? 'min' : v])) as Record<WinName, WindowState>),
    [],
  );

  /** Default positions: right of centre, next to the dock, so the patient stays free. */
  const place = useCallback(
    (name: WinName) =>
      ({ w, h }: { w: number; h: number }): Point => {
        const top = (document.querySelector('.menubar')?.getBoundingClientRect().bottom ?? 34) + 20;
        const right = (document.querySelector('.dock')?.getBoundingClientRect().left ?? window.innerWidth) - 16;
        if (name === 'transcript') {
          return { x: right - w, y: top };
        }
        const transcript = rectOf('transcript');
        const col = transcript ? transcript.left - 12 : right;
        if (name === 'type') {
          return { x: col - w, y: window.innerHeight - h - 76 };
        }
        let y = top;
        if (name !== 'keys') {
          for (const other of ['station', 'notes', 'exams', 'mic', 'hint'] as const) {
            const r = other === name ? null : rectOf(other);
            if (r && r.right > col - w && r.left < col) {
              y = Math.max(y, r.bottom + 12);
            }
          }
        }
        return { x: col - w, y };
      },
    [],
  );
  const placers = useMemo(
    () => Object.fromEntries((Object.keys(TITLES) as WinName[]).map((name) => [name, place(name)])) as Record<WinName, ReturnType<typeof place>>,
    [place],
  );

  useEffect(() => {
    const list = transcriptRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [session.transcript, session.partial, windows.transcript]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (ending || touring || leaving) {
        return;
      }
      if (event.key === 'Escape') {
        if (focused && !document.querySelector('.menu__panel')) {
          setWin(focused, 'closed');
        }
        return;
      }
      if (!event.altKey || event.metaKey || event.ctrlKey) {
        return;
      }
      const target = WINDOW_KEYS[event.code];
      if (target) {
        event.preventDefault();
        toggle(target);
      } else if (event.code === 'KeyJ') {
        event.preventDefault();
        setZoomManual((z) => !z);
      } else if (event.code === 'KeyP' && practice) {
        event.preventDefault();
        session.togglePause();
      } else if (event.code === 'KeyU') {
        event.preventDefault();
        session.toggleMute();
      } else if (event.code === 'KeyC' && practice) {
        event.preventDefault();
        toggleSubtitles();
      } else if (event.code === 'KeyE') {
        event.preventDefault();
        setEnding(true);
      } else if (event.code === 'KeyM') {
        event.preventDefault();
        hideAll();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ending, touring, leaving, focused, toggle, practice, session, hideAll, setWin, toggleSubtitles]);

  const send = (event: FormEvent) => {
    event.preventDefault();
    const text = typed.trim();
    if (text) {
      session.sendText(text);
      setTyped('');
    }
  };

  const speakingLabel = leaving
    ? angryExit
      ? 'The patient leaves the room in anger'
      : 'The patient is leaving the room'
    : touring
      ? 'The patient enters after the tour'
      : session.waiting
        ? 'Connecting to the patient…'
        : session.paused
          ? 'Paused. The patient waits.'
          : state === 'lost'
            ? 'Connection lost. End the consultation to keep your progress.'
            : state === 'patient'
              ? 'Patient speaking'
              : micOff
                ? 'Microphone off. Type instead or allow the microphone.'
                : session.muted
                  ? 'Microphone muted. The patient cannot hear you.'
                  : studentTalking
                    ? 'You are speaking'
                    : pushToTalk && !realVoice
                      ? 'Hold Space to talk'
                      : 'Listening';

  const windowProps = (name: WinName) => ({
    name,
    title: TITLES[name],
    state: windows[name],
    focused: focused === name,
    z: 30 + order.indexOf(name),
    place: placers[name],
    onFocus: () => focus(name),
    onClose: () => setWin(name, 'closed'),
    onMinimize: () => setWin(name, 'min'),
  });

  return (
    <div
      ref={rootRef}
      data-talking={studentTalking}
      className={`screen live ${leaving ? 'is-leaving' : ''} ${largeText ? 'large-text' : ''} ${session.paused ? 'is-paused' : ''} ${lastMinute ? 'is-last-minute' : ''}`}
      data-state={state}
      data-mode={choice.mode}>
      <div className='live__stage' onDoubleClick={() => setZoomManual((z) => !z)}>
        <div className={`stage ${!leaving && (zoomManual || (autoZoom && state === 'patient')) ? 'is-zoomed' : ''} ${pan ? 'is-panning' : ''}`}>
          <div className='stage__pan'>
            <PatientScene
              sex={sex}
              phase={leaving ? 'walkout' : scenePhase}
              onLeft={onLeft}
              angryExit={angryExit}
              mood={session.mood}
              speaking={session.speaking ?? (studentTalking ? 'student' : null)}
              onSeated={onSeated}
              onError={() => setSceneFailed(true)}
              lookAround={pan}
            />
          </div>
        </div>
      </div>

      <MenuBar label='Session menu bar'>
        <span className='menubar__brand'>CATE AI</span>
        <Menu label='Session'>
          {practice && (
            <>
              <MenuItem checked={session.paused} kbd={shortcut('P')} onSelect={session.togglePause}>
                Pause
              </MenuItem>
              <MenuItem
                disabled={scenePhase !== 'live'}
                onSelect={() => {
                  session.extend(EXTEND_SEC);
                  toast('Two minutes added.');
                }}>
                Extend by 2 minutes
              </MenuItem>
            </>
          )}
          <MenuItem checked={session.muted} kbd={shortcut('U')} onSelect={session.toggleMute}>
            Mute microphone
          </MenuItem>
          {!realVoice && (
            <MenuItem
              onSelect={() => {
                mic.restart();
                toast('Microphone restarted.');
              }}>
              Restart microphone
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem kbd={shortcut('E')} onSelect={() => setEnding(true)}>
            End consultation…
          </MenuItem>
        </Menu>
        <Menu label='View' className='menu--secondary'>
          {practice && (
            <MenuItem checked={windows.transcript === 'open'} kbd={shortcut('T')} onSelect={() => viewToggle('transcript')}>
              Transcript
            </MenuItem>
          )}
          {practice && (
            <MenuItem checked={windows.hint === 'open'} kbd={shortcut('H')} onSelect={() => viewToggle('hint')}>
              Hint
            </MenuItem>
          )}
          <MenuItem checked={windows.station === 'open'} kbd={shortcut('I')} onSelect={() => viewToggle('station')}>
            Station card
          </MenuItem>
          <MenuItem checked={windows.exams === 'open'} kbd={shortcut('X')} onSelect={() => viewToggle('exams')}>
            Examinations
          </MenuItem>
          {practice && (
            <MenuItem checked={windows.type === 'open'} kbd={shortcut('K')} onSelect={() => viewToggle('type')}>
              Type instead
            </MenuItem>
          )}
          <MenuSeparator />
          {practice && (
            <MenuItem checked={subtitles} kbd={shortcut('C')} onSelect={toggleSubtitles}>
              Subtitles
            </MenuItem>
          )}
          <MenuItem checked={zoomManual} kbd={shortcut('J')} onSelect={() => setZoomManual((v) => !v)}>
            Zoom on patient
          </MenuItem>
          <MenuItem checked={autoZoom} onSelect={() => setAutoZoom((v) => !v)}>
            Zoom when the patient speaks
          </MenuItem>
          <MenuItem checked={pan} onSelect={() => setPan((v) => !v)}>
            Look around with the mouse
          </MenuItem>
          {session.roomSound && (
            <MenuItem checked={session.roomSound.on} onSelect={() => session.roomSound?.set(!session.roomSound.on)}>
              Room sound
            </MenuItem>
          )}
          {practice && (
            <MenuItem checked={largeText} onSelect={() => setLargeText((v) => !v)}>
              Larger transcript text
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem kbd={shortcut('M')} onSelect={hideAll}>
            Hide all windows
          </MenuItem>
          {import.meta.env.DEV && preview && (
            <>
              <MenuSeparator />
              <SubMenu label='Preview state'>
                <MenuItem
                  radio
                  checked={state === 'live'}
                  onSelect={() => {
                    preview.setLost(false);
                    preview.stopSpeaking();
                  }}>
                  Live
                </MenuItem>
                <MenuItem radio checked={state === 'patient'} onSelect={preview.speakNext}>
                  Patient speaking
                </MenuItem>
                <MenuItem radio checked={state === 'warning'} onSelect={preview.lastMinute}>
                  Last minute
                </MenuItem>
                <MenuItem radio checked={state === 'lost'} onSelect={() => preview.setLost(true)}>
                  Connection lost
                </MenuItem>
              </SubMenu>
            </>
          )}
        </Menu>
        <Menu label='Help' className='menu--secondary'>
          <MenuItem kbd={shortcut('/')} onSelect={() => open('keys')}>
            Keyboard shortcuts
          </MenuItem>
          <MenuItem onSelect={() => toast('Grading runs after the session. You see pass, borderline or fail per domain.')}>
            How grading works
          </MenuItem>
        </Menu>

        <div className='menubar__end'>
          {session.demo && <span className='live__demo'>Demo mode</span>}
          <span className='live__station'>{stationLine(choice)}</span>
          <button
            className={`live__mic ${micOff ? 'is-off' : ''} ${session.muted ? 'is-muted' : ''}`}
            type='button'
            aria-label={micOff ? 'Microphone off, open microphone settings' : session.muted ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={micOff ? undefined : session.muted}
            title={micOff ? undefined : `${session.muted ? 'Unmute' : 'Mute'} (${shortcut('U')})`}
            onClick={() => (micOff ? toggle('mic') : session.toggleMute())}>
            <Icon name={micOff || session.muted ? 'micOff' : 'mic'} size='sm' />
            <span className='level' aria-hidden='true'>
              <i />
              <i />
              <i />
            </span>
          </button>
          {practice && (
            <button
              className={`live__ctl ${subtitles ? 'is-on' : ''}`}
              type='button'
              aria-label='Subtitles'
              aria-pressed={subtitles}
              title={`Subtitles (${shortcut('C')})`}
              onClick={toggleSubtitles}>
              <Icon name='captions' size='sm' />
            </button>
          )}
          {practice && (
            <button
              className={`live__ctl ${session.paused ? 'is-on' : ''}`}
              type='button'
              aria-label={session.paused ? 'Resume' : 'Pause'}
              aria-pressed={session.paused}
              title={`${session.paused ? 'Resume' : 'Pause'} (${shortcut('P')})`}
              disabled={scenePhase !== 'live' || leaving}
              onClick={session.togglePause}>
              <Icon name={session.paused ? 'play' : 'pause'} size='sm' />
            </button>
          )}
          <span className='timer' role='timer' aria-label={`Time left ${stamp(session.timeLeftSec)}`}>
            {stamp(session.timeLeftSec)}
          </span>
          <button className='live__end' type='button' onClick={() => setEnding(true)}>
            End
          </button>
        </div>
      </MenuBar>

      <nav className='dock glass' aria-label='Session tools'>
        {DOCK.filter((d) => practice || !d.practiceOnly).map((d) => (
          <button
            key={d.name}
            className={`dock__item ${windows[d.name] === 'open' ? 'is-open' : ''} ${windows[d.name] === 'min' ? 'is-min' : ''}`}
            type='button'
            data-dock={d.name}
            aria-label={TITLES[d.name]}
            aria-pressed={windows[d.name] === 'open'}
            onClick={() => toggle(d.name)}>
            <Icon name={d.icon} />
            <span className='dock__tip'>{TITLES[d.name]}</span>
          </button>
        ))}
        <span className='dock__sep' aria-hidden='true' />
        <button
          className={`dock__item ${windows.mic === 'open' ? 'is-open' : ''} ${windows.mic === 'min' ? 'is-min' : ''}`}
          type='button'
          data-dock='mic'
          aria-label={TITLES.mic}
          aria-pressed={windows.mic === 'open'}
          onClick={() => toggle('mic')}>
          <Icon name='mic' />
          <span className='dock__tip'>{TITLES.mic}</span>
        </button>
      </nav>

      {practice && (
        <FloatingWindow {...windowProps('transcript')} footer="Captions for the patient's voice. Hidden in test mode.">
          <ol ref={transcriptRef} className='transcript' aria-live='off'>
            {session.transcript.map((line) => (
              <li key={`${line.at}-${line.speaker}-${line.text.slice(0, 12)}`} className={line.speaker === 'patient' ? 'is-patient' : ''}>
                <time>{stamp(line.at)}</time>
                <span className='avatar' aria-hidden='true'>
                  {line.speaker === 'patient' ? <PatientAvatar /> : <StudentAvatar />}
                </span>
                <b>{line.speaker === 'patient' ? 'Patient' : 'You'}</b>
                <p>{line.text}</p>
              </li>
            ))}
            {session.partial && (
              <li className='is-live'>
                <time>{stamp(session.elapsedSec)}</time>
                <span className='avatar' aria-hidden='true'>
                  <StudentAvatar />
                </span>
                <b>You</b>
                <p>
                  {session.partial}
                  <span className='caret' aria-hidden='true' />
                </p>
              </li>
            )}
          </ol>
        </FloatingWindow>
      )}

      <FloatingWindow {...windowProps('station')}>
        <div className='win__body'>
          <p className='eyebrow'>{session.station}</p>
          <p className='station__name'>{BLOCK_LABEL[choice.block]}</p>
          <dl className='facts'>
            <div>
              <dt>Difficulty</dt>
              <dd>{LEVEL_LABEL[choice.level]}</dd>
            </div>
            <div>
              <dt>Mode</dt>
              <dd>{MODE_LABEL[choice.mode]}</dd>
            </div>
            <div>
              <dt>Time limit</dt>
              <dd>{Math.round(timeLimitSec / 60)} minutes</dd>
            </div>
          </dl>
          <p className='task'>{session.task}</p>
        </div>
      </FloatingWindow>

      <FloatingWindow {...windowProps('notes')} footer='Only you see these notes. They are not graded.'>
        <div className='win__body notes'>
          <label className='sr-only' htmlFor='notes-editor'>
            Notes
          </label>
          <textarea
            id='notes-editor'
            className='notes__editor'
            placeholder='Write down findings while you listen, as on paper in a real OSCE.'
            spellCheck={false}
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </div>
      </FloatingWindow>

      <FloatingWindow {...windowProps('exams')} footer={session.demo ? undefined : 'Choose with care: the examination points are limited.'}>
        <ExamPanel
          sessionId={session.demo ? null : sessionId}
          results={exams}
          remaining={examsLeft}
          elapsedSec={session.elapsedSec}
          locked={leaving}
          onResult={onExamResult}
        />
      </FloatingWindow>

      {practice && (
        <FloatingWindow {...windowProps('hint')}>
          <div className='win__body'>
            <p className='hint-copy'>{hint}</p>
            <p className='win-note'>Hints are available in practice mode only.</p>
          </div>
        </FloatingWindow>
      )}

      {practice && (
        <FloatingWindow {...windowProps('type')}>
          <form className='win__body type-form' onSubmit={send}>
            <label className='sr-only' htmlFor='type-input'>
              Question for the patient
            </label>
            <input
              id='type-input'
              className='input'
              type='text'
              placeholder='Type a question for the patient'
              autoComplete='off'
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <button className='btn btn--primary' type='submit'>
              Send
            </button>
            <p className='win-note'>Use this when the room is too loud for speech.</p>
          </form>
        </FloatingWindow>
      )}

      <FloatingWindow {...windowProps('mic')}>
        <div className='win__body'>
          {!realVoice && (
            <label className='field'>
              <span className='label'>Input</span>
              <span className='select-wrap'>
                <select className='input' value={mic.deviceId} disabled={mic.devices.length === 0} onChange={(e) => mic.selectDevice(e.target.value)}>
                  {mic.devices.length === 0 && <option value=''>Default microphone</option>}
                  {mic.devices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </option>
                  ))}
                </select>
                <Icon name='chevDown' size='sm' />
              </span>
            </label>
          )}
          <MicLevel threshold={noiseGate} onThresholdChange={setNoiseGate} heard={mic.talking} />
          {micOff && (
            <p className='error-text mic-error' role='alert'>
              {mic.status === 'denied'
                ? 'The browser blocked the microphone. Allow it next to the address bar.'
                : 'This browser cannot use a microphone here.'}{' '}
              <button className='btn' type='button' onClick={() => void mic.request()}>
                Try again
              </button>
            </p>
          )}
          {!realVoice && (
            <label className='switch'>
              <span>Push to talk</span>
              <input type='checkbox' role='switch' aria-checked={pushToTalk} checked={pushToTalk} onChange={(e) => setPushToTalk(e.target.checked)} />
              <span className='switch__track' />
            </label>
          )}
          <p className='win-note'>
            {realVoice
              ? "The patient hears the browser's default microphone while the timer runs."
              : pushToTalk
                ? 'Hold Space to talk. The patient hears you only while you hold it.'
                : 'The patient hears you while the timer runs.'}
          </p>
        </div>
      </FloatingWindow>

      <FloatingWindow {...windowProps('keys')}>
        <dl className='win__body keys'>
          {(
            [
              ...(practice ? ([['Transcript', 'T']] as const) : []),
              ...(practice ? ([['Hint', 'H']] as const) : []),
              ['Station card', 'I'],
              ['Notes', 'N'],
              ['Examinations', 'X'],
              ...(practice ? ([['Type instead', 'K']] as const) : []),
              ['Zoom on patient', 'J'],
              ['Mute microphone', 'U'],
              ...(practice ? ([['Pause', 'P']] as const) : []),
              ...(practice ? ([['Subtitles', 'C']] as const) : []),
              ['End consultation', 'E'],
              ['Hide all windows', 'M'],
            ] as const
          ).map(([label, key]) => (
            <Fragment key={label}>
              <div>
                <dt>{label}</dt>
                <dd>
                  <kbd>{shortcut(key)}</kbd>
                </dd>
              </div>
            </Fragment>
          ))}
          <div>
            <dt>Close window</dt>
            <dd>
              <kbd>Esc</kbd>
            </dd>
          </div>
        </dl>
      </FloatingWindow>

      {practice && subtitles && session.subtitle && (
        <div className='subtitle' aria-hidden='true'>
          <p className='subtitle__text'>
            {session.subtitle.words.map((word, i) => (
              // oxlint-disable-next-line react/no-array-index-key
              <Fragment key={i}>
                <span className={`w ${i < (session.subtitle?.shown ?? 0) ? 'on' : ''}`}>{word}</span>{' '}
              </Fragment>
            ))}
          </p>
        </div>
      )}

      {session.paused && !leaving && (
        <div className='paused-card glass'>
          <p className='paused-card__title'>Paused</p>
          <p className='paused-card__text'>The timer, your microphone and the patient wait for you.</p>
          <button className='btn btn--primary' type='button' onClick={session.togglePause}>
            <Icon name='play' size='sm' />
            Resume
          </button>
        </div>
      )}

      <div className='speaking glass' role='status' aria-live='polite'>
        <span className='speaking__dot' aria-hidden='true' />
        <span className='speaking__label'>{speakingLabel}</span>
        <span className='speaking__wave' aria-hidden='true'>
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>

      {touring && <Tour steps={TOUR_STEPS} onDone={onTourDone} />}

      <ConfirmDialog
        open={ending}
        title='End the consultation?'
        text='You write your report next. The patient leaves the room.'
        confirmLabel='End consultation'
        onCancel={() => setEnding(false)}
        onConfirm={() => {
          setEnding(false);
          session.finish('student');
        }}
      />
    </div>
  );
};
