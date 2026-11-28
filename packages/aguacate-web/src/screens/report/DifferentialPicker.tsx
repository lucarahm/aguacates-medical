import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { Icon } from '@/components/Icon';

export interface DifferentialPickerProps {
  value: string[];
  onChange: (value: string[]) => void;
  suggestions: string[];
}

const MIN_CHARS = 2;
const MAX_OPTIONS = 8;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Chips for the chosen differentials and an input that suggests catalogue names after two letters. Free text is allowed too. */
export const DifferentialPicker = ({ value, onChange, suggestions }: DifferentialPickerProps) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < MIN_CHARS) {
      return [];
    }
    return suggestions
      .filter((name) => name.toLowerCase().includes(q) && !value.some((chosen) => same(chosen, name)))
      .sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)))
      .slice(0, MAX_OPTIONS);
  }, [query, suggestions, value]);
  const expanded = open && options.length > 0;

  const add = (name: string, refocus = true) => {
    const text = name.trim();
    if (text && !value.some((chosen) => same(chosen, text))) {
      onChange([...value, text]);
    }
    setQuery('');
    setActive(0);
    if (refocus) {
      inputRef.current?.focus();
    }
  };

  const remove = (name: string) => {
    onChange(value.filter((chosen) => chosen !== name));
    inputRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && options.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % options.length);
    } else if (event.key === 'ArrowUp' && options.length > 0) {
      event.preventDefault();
      setActive((i) => (i - 1 + options.length) % options.length);
    } else if (event.key === 'Enter' || event.key === ',') {
      if (!query.trim()) {
        return;
      }
      event.preventDefault();
      add(expanded ? (options[active] ?? query) : query);
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'Backspace' && !query && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className='picker'>
      <div className='input picker__box'>
        {value.map((name) => (
          <span key={name} className='picker__chip'>
            {name}
            <button type='button' aria-label={`Remove ${name}`} onClick={() => remove(name)}>
              <Icon name='close' size='sm' />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          className='picker__input'
          role='combobox'
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete='list'
          aria-activedescendant={expanded ? `${listId}-${active}` : undefined}
          aria-label='Add a differential'
          value={query}
          placeholder={value.length === 0 ? 'Type two letters for suggestions, Enter to add' : 'Add another'}
          autoComplete='off'
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            // Typed text counts even without Enter, so the submit button never drops it.
            if (query.trim()) {
              add(query, false);
            }
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {expanded && (
        <div className='picker__list glass' id={listId} role='listbox' aria-label='Suggested diagnoses'>
          {options.map((name, i) => (
            <div
              key={name}
              id={`${listId}-${i}`}
              role='option'
              tabIndex={-1}
              aria-selected={i === active}
              className={i === active ? 'is-active' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                add(name);
              }}
              onMouseEnter={() => setActive(i)}>
              {name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
