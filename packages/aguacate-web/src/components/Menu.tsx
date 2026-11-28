import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Icon } from './Icon';

interface GroupState {
  openId: string | null;
  setOpenId: (id: string | null) => void;
}

const GroupContext = createContext<GroupState | null>(null);
const CloseContext = createContext<() => void>(() => {});

/** Menus in one group switch on hover while one of them is open, like a macOS menu bar. */
export const MenuGroup = ({ children }: { children: ReactNode }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const value = useMemo(() => ({ openId, setOpenId }), [openId]);
  return <GroupContext.Provider value={value}>{children}</GroupContext.Provider>;
};

export const MenuBar = ({ label, children }: { label: string; children: ReactNode }) => (
  <MenuGroup>
    <header className='menubar' role='menubar' aria-label={label}>
      {children}
    </header>
  </MenuGroup>
);

const ITEM_SELECTOR = ':scope > .menu__item, :scope > .menu__sub > .menu__item';

const moveFocus = (event: KeyboardEvent<HTMLElement>) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(ITEM_SELECTOR)].filter((item) => !item.disabled);
  const index = items.indexOf(document.activeElement as HTMLButtonElement);
  const next = event.key === 'ArrowDown' ? index + 1 : index - 1;
  items[(next + items.length) % items.length]?.focus();
};

export interface MenuProps {
  label: ReactNode;
  ariaLabel?: string;
  align?: 'left' | 'right';
  className?: string;
  triggerClassName?: string;
  children: ReactNode;
}

export const Menu = ({ label, ariaLabel, align = 'left', className, triggerClassName = 'menu__trigger', children }: MenuProps) => {
  const group = useContext(GroupContext);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const focusFirst = useRef(false);
  const open = group?.openId === id;
  const setOpenId = group?.setOpenId;

  const close = useCallback(() => setOpenId?.(null), [setOpenId]);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (focusFirst.current) {
      focusFirst.current = false;
      panel.current?.querySelector<HTMLButtonElement>('.menu__item:not(:disabled)')?.focus();
    }
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        close();
      }
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, close]);

  return (
    <div ref={root} className={`menu ${className ?? ''}`}>
      <button
        ref={trigger}
        className={triggerClassName}
        type='button'
        role='menuitem'
        aria-label={ariaLabel}
        aria-haspopup='true'
        aria-expanded={open}
        onClick={(event) => {
          focusFirst.current = event.detail === 0;
          setOpenId?.(open ? null : id);
        }}
        onPointerEnter={() => {
          if (group?.openId && !open) {
            setOpenId?.(id);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            focusFirst.current = true;
            setOpenId?.(id);
          }
        }}>
        {label}
      </button>
      {open && (
        <div
          ref={panel}
          className={`menu__panel glass ${align === 'right' ? 'menu__panel--right' : ''}`}
          role='menu'
          tabIndex={-1}
          onKeyDown={moveFocus}>
          <CloseContext.Provider value={close}>{children}</CloseContext.Provider>
        </div>
      )}
    </div>
  );
};

export interface MenuItemProps {
  children: ReactNode;
  onSelect?: () => void;
  checked?: boolean;
  radio?: boolean;
  kbd?: string;
  disabled?: boolean;
}

export const MenuItem = ({ children, onSelect, checked, radio, kbd, disabled }: MenuItemProps) => {
  const close = useContext(CloseContext);
  const role = checked === undefined ? 'menuitem' : radio ? 'menuitemradio' : 'menuitemcheckbox';
  return (
    <button
      className='menu__item'
      type='button'
      role={role}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        close();
        onSelect?.();
      }}>
      {children}
      {kbd && <kbd>{kbd}</kbd>}
    </button>
  );
};

export const MenuSeparator = () => <hr />;

export const SubMenu = ({ label, children }: { label: string; children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  const item = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const show = (focus: boolean) => {
    setOpen(true);
    if (focus) {
      requestAnimationFrame(() => panel.current?.querySelector<HTMLButtonElement>('.menu__item')?.focus());
    }
  };

  return (
    <div className='menu__sub' onPointerEnter={() => show(false)} onPointerLeave={() => setOpen(false)}>
      <button
        ref={item}
        className='menu__item'
        type='button'
        role='menuitem'
        aria-haspopup='true'
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          show(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') {
            show(true);
          }
        }}>
        {label}
        <Icon name='chevRight' className='menu__chev' />
      </button>
      {open && (
        <div
          ref={panel}
          className='menu__panel menu__panel--sub glass'
          role='menu'
          tabIndex={-1}
          onKeyDown={(event) => {
            moveFocus(event);
            if (event.key === 'ArrowLeft') {
              setOpen(false);
              item.current?.focus();
            }
          }}>
          {children}
        </div>
      )}
    </div>
  );
};
