import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';

export type WindowState = 'open' | 'min' | 'closed';

export interface Point {
  x: number;
  y: number;
}

export interface FloatingWindowProps {
  name: string;
  title: string;
  state: WindowState;
  focused: boolean;
  z: number;
  className?: string;
  footer?: ReactNode;
  children: ReactNode;
  /** First position, chosen by the session screen so the window does not cover the patient. */
  place: (size: { w: number; h: number }) => Point;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
}

const narrow = () => window.matchMedia('(max-width: 720px)').matches;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const menubarBottom = () => document.querySelector('.menubar')?.getBoundingClientRect().bottom ?? 34;
const dockLeft = () => document.querySelector('.dock')?.getBoundingClientRect().left ?? window.innerWidth;

const clamp = (el: HTMLElement, p: Point): Point => {
  const maxX = dockLeft() - el.offsetWidth - 8;
  const maxY = window.innerHeight - el.offsetHeight - 8;
  return {
    x: Math.round(Math.max(8, Math.min(p.x, maxX))),
    y: Math.round(Math.max(menubarBottom() + 8, Math.min(p.y, maxY))),
  };
};

/** Animates a window to or from its dock icon, like the macOS minimize effect. */
const genie = (el: HTMLElement, name: string, direction: 'in' | 'out'): Promise<unknown> => {
  const button = document.querySelector(`[data-dock="${name}"]`);
  if (reduceMotion() || !button) {
    return Promise.resolve();
  }
  const from = el.getBoundingClientRect();
  const to = button.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const scale = Math.max(to.width / from.width, 0.08);
  const docked = { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0 };
  const normal = { transform: 'none', opacity: 1 };
  return el
    .animate(direction === 'out' ? [normal, docked] : [docked, normal], { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' })
    .finished.catch(() => undefined);
};

export const FloatingWindow = ({
  name,
  title,
  state,
  focused,
  z,
  className,
  footer,
  children,
  place,
  onFocus,
  onClose,
  onMinimize,
}: FloatingWindowProps) => {
  const ref = useRef<HTMLElement>(null);
  const [pos, setPos] = useState<Point | null>(null);
  const [zoomed, setZoomed] = useState<{ pos: Point } | null>(null);
  const previous = useRef<WindowState>(state);
  const shown = state !== 'closed';

  // Minimizing hides the window only after the dock animation, so `display` is set here and not through React state.
  useEffect(() => {
    const was = previous.current;
    previous.current = state;
    const el = ref.current;
    if (!el) {
      return undefined;
    }
    if (state === 'open') {
      el.style.display = '';
      if (was === 'min') {
        void genie(el, name, 'in');
      }
      return undefined;
    }
    if (state === 'min' && was === 'open') {
      let cancelled = false;
      void genie(el, name, 'out').then(() => {
        if (!cancelled) {
          el.style.display = 'none';
        }
      });
      return () => {
        cancelled = true;
      };
    }
    el.style.display = state === 'min' ? 'none' : '';
    return undefined;
  }, [state, name]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (shown && el && !pos) {
      setPos(clamp(el, place({ w: el.offsetWidth, h: el.offsetHeight })));
    }
  }, [shown, pos, place]);

  useEffect(() => {
    const onResize = () => {
      const el = ref.current;
      if (el) {
        setPos((p) => (p ? clamp(el, p) : p));
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const toggleZoom = useCallback(() => {
    const el = ref.current;
    if (!el || narrow()) {
      return;
    }
    if (zoomed) {
      setPos(zoomed.pos);
      setZoomed(null);
      return;
    }
    if (pos) {
      setZoomed({ pos });
    }
    const top = menubarBottom() + 12;
    const width = Math.min(560, dockLeft() - 40);
    setPos({ x: Math.round(dockLeft() - width - 16), y: top });
  }, [zoomed, pos]);

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (event.button !== 0 || !el || !pos || narrow() || (event.target as HTMLElement).closest('.lights')) {
      return;
    }
    const start = { x: event.clientX, y: event.clientY, left: pos.x, top: pos.y };
    const bar = event.currentTarget;
    bar.setPointerCapture(event.pointerId);
    el.classList.add('is-dragging');
    const move = (e: PointerEvent) => setPos(clamp(el, { x: start.left + e.clientX - start.x, y: start.top + e.clientY - start.y }));
    const end = () => {
      el.classList.remove('is-dragging');
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', end);
      bar.removeEventListener('pointercancel', end);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  };

  const style = {
    'zIndex': z,
    '--x': pos ? `${pos.x}px` : '0px',
    '--y': pos ? `${pos.y}px` : '0px',
    'visibility': pos ? undefined : 'hidden',
  } as CSSProperties;

  return (
    <section
      ref={ref}
      className={`win glass win--${name} ${focused ? 'is-focused' : ''} ${zoomed ? 'is-zoomed' : ''} ${className ?? ''}`}
      style={style}
      hidden={!shown}
      aria-label={title}
      onPointerDown={onFocus}>
      <div className='win__bar' onPointerDown={startDrag} onDoubleClick={(e) => !(e.target as HTMLElement).closest('.lights') && toggleZoom()}>
        <div className='lights'>
          <button className='light light--close' type='button' aria-label={`Close ${title.toLowerCase()}`} onClick={onClose} />
          <button className='light light--min' type='button' aria-label={`Minimize ${title.toLowerCase()}`} onClick={onMinimize} />
          <button className='light light--zoom' type='button' aria-label={`Zoom ${title.toLowerCase()}`} onClick={toggleZoom} />
        </div>
        <h2 className='win__title'>{title}</h2>
      </div>
      {children}
      {footer && <p className='win__foot'>{footer}</p>}
    </section>
  );
};
