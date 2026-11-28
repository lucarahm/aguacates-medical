import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { Icon } from './Icon';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  tone?: 'info' | 'error';
  /** A toast with actions stays until the user acts or closes it. */
  actions?: ToastAction[];
  /** Replaces an open toast with the same id instead of stacking a second one. */
  id?: string;
}

type Show = (message: string, options?: ToastOptions) => void;

interface ToastApi {
  show: Show;
  dismiss: (id: string) => void;
}

interface Message extends ToastOptions {
  text: string;
  key: number;
}

const ToastContext = createContext<ToastApi>({ show: () => {}, dismiss: () => {} });

export const useToast = (): Show => useContext(ToastContext).show;

export const useDismissToast = () => useContext(ToastContext).dismiss;

export const reloadAction: ToastAction = { label: 'Reload', onClick: () => window.location.reload() };

const INFO_MS = 3200;

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [message, setMessage] = useState<Message | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback<Show>((text, options = {}) => {
    window.clearTimeout(timer.current);
    setMessage({ ...options, text, key: Date.now() });
    if (!options.actions?.length) {
      timer.current = window.setTimeout(() => setMessage(null), INFO_MS);
    }
  }, []);

  const dismiss = useCallback((id: string) => setMessage((current) => (current?.id === id ? null : current)), []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  const sticky = Boolean(message?.actions?.length);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {message && (
        <div
          key={message.key}
          className={`toast glass ${message.tone === 'error' ? 'toast--error' : ''} ${sticky ? 'toast--sticky' : ''}`}
          role={message.tone === 'error' ? 'alert' : 'status'}>
          <span className='toast__text'>{message.text}</span>
          {sticky && (
            <span className='toast__actions'>
              {message.actions?.map((action) => (
                <button
                  key={action.label}
                  className='btn toast__btn'
                  type='button'
                  onClick={() => {
                    setMessage(null);
                    action.onClick();
                  }}>
                  {action.label}
                </button>
              ))}
              <button className='toast__close' type='button' aria-label='Close' onClick={() => setMessage(null)}>
                <Icon name='close' size='sm' />
              </button>
            </span>
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
};

const ERROR_COOLDOWN_MS = 10_000;

/** Reports lost network and uncaught errors anywhere in the app, with a reload button. Mount once inside `ToastProvider`. */
export const AppIssueToasts = () => {
  const { show, dismiss } = useContext(ToastContext);

  useEffect(() => {
    let lastError = 0;
    const issue = () => {
      if (Date.now() - lastError < ERROR_COOLDOWN_MS) {
        return;
      }
      lastError = Date.now();
      show('Something went wrong. Reload the page if the app stops responding.', { tone: 'error', id: 'issue', actions: [reloadAction] });
    };
    const offline = () => show('You are offline. Check the network connection.', { tone: 'error', id: 'offline', actions: [reloadAction] });
    const online = () => {
      dismiss('offline');
      show('You are back online.');
    };
    window.addEventListener('error', issue);
    window.addEventListener('unhandledrejection', issue);
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('error', issue);
      window.removeEventListener('unhandledrejection', issue);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, [show, dismiss]);

  return null;
};
