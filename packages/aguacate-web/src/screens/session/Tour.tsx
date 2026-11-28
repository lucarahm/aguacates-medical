import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

import { Icon } from '@/components/Icon';

import './tour.css';

export interface TourStep {
  /** CSS selector of the element to explain. Without one, the card sits in the centre. */
  target?: string;
  title: string;
  text: string;
}

export interface TourProps {
  steps: TourStep[];
  onDone: () => void;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 8;
const CARD_W = 320;
const GAP = 14;

const measure = (selector?: string): Rect | null => {
  if (!selector) {
    return null;
  }
  const el = document.querySelector<HTMLElement>(selector);
  if (!el || el.hidden || el.offsetParent === null) {
    return null;
  }
  const r = el.getBoundingClientRect();
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
};

/** Card next to the spotlight: below if it fits, else above, else beside; always inside the viewport. */
const cardPosition = (rect: Rect | null, cardH: number): CSSProperties => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(CARD_W, vw - 24);
  if (!rect) {
    return { width: w, left: (vw - w) / 2, top: Math.max(24, (vh - cardH) / 2) };
  }
  const clampX = (x: number) => Math.min(Math.max(12, x), vw - w - 12);
  const clampY = (y: number) => Math.min(Math.max(12, y), vh - cardH - 12);
  if (rect.top + rect.height + GAP + cardH < vh - 12) {
    return { width: w, left: clampX(rect.left + rect.width / 2 - w / 2), top: rect.top + rect.height + GAP };
  }
  if (rect.top - GAP - cardH > 12) {
    return { width: w, left: clampX(rect.left + rect.width / 2 - w / 2), top: rect.top - GAP - cardH };
  }
  const left = rect.left - GAP - w > 12 ? rect.left - GAP - w : rect.left + rect.width + GAP;
  return { width: w, left: clampX(left), top: clampY(rect.top + rect.height / 2 - cardH / 2) };
};

export const Tour = ({ steps, onDone }: TourProps) => {
  const [visible, setVisible] = useState<TourStep[]>([]);
  const [index, setIndex] = useState(0);

  // Wait one frame so the session windows have their places; steps whose element is missing (test mode) drop out.
  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(steps.filter((s) => !s.target || measure(s.target))));
    return () => cancelAnimationFrame(id);
  }, [steps]);

  const [rect, setRect] = useState<Rect | null>(null);
  const [cardH, setCardH] = useState(180);
  const card = useRef<HTMLDivElement>(null);
  const step = visible[Math.min(index, visible.length - 1)];
  const last = index >= visible.length - 1;

  const next = useCallback(() => (last ? onDone() : setIndex((i) => i + 1)), [last, onDone]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  useLayoutEffect(() => {
    const update = () => {
      setRect(measure(step?.target));
      setCardH(card.current?.offsetHeight ?? 180);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [step]);

  useEffect(() => {
    card.current?.querySelector<HTMLButtonElement>('.tour__next')?.focus();
  }, [index]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onDone();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        next();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [next, back, onDone]);

  if (!step) {
    return null;
  }

  return (
    <div className='tour' role='dialog' aria-modal='true' aria-labelledby='tour-title' aria-describedby='tour-text'>
      <div className={`tour__spot ${rect ? '' : 'is-none'}`} style={rect ?? undefined} aria-hidden='true' />
      <div ref={card} key={index} className='tour__card glass' style={cardPosition(rect, cardH)}>
        <p className='tour__count'>
          {index + 1} of {visible.length}
        </p>
        <h2 className='tour__title' id='tour-title'>
          {step.title}
        </h2>
        <p className='tour__text' id='tour-text'>
          {step.text}
        </p>
        <div className='tour__dots' aria-hidden='true'>
          {visible.map((s, i) => (
            <i key={s.title} className={i === index ? 'is-on' : ''} />
          ))}
        </div>
        <div className='tour__actions'>
          <button className='tour__skip' type='button' onClick={onDone}>
            Skip tour
          </button>
          {index > 0 && (
            <button className='btn' type='button' onClick={back}>
              Back
            </button>
          )}
          <button className='btn btn--primary tour__next' type='button' onClick={next}>
            {last ? 'Start session' : 'Next'}
            <Icon name='arrowRight' size='sm' />
          </button>
        </div>
      </div>
    </div>
  );
};
