import { forwardRef, useId, useMemo, useState, type KeyboardEvent } from 'react';

import { fuzzyRank } from './fuzzy';

export interface DiagnosisSelectProps {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  invalid?: boolean;
  describedBy?: string;
}

const MAX_OPTIONS = 8;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** One catalogue diagnosis, picked by typing and choosing from the list. Without a loaded catalogue the field takes free text. */
export const DiagnosisSelect = forwardRef<HTMLInputElement, DiagnosisSelectProps>(({ value, onChange, suggestions, invalid, describedBy }, ref) => {
  const [query, setQuery] = useState(value);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const freeText = suggestions.length === 0;

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || same(query, value)) {
      return suggestions.slice(0, MAX_OPTIONS);
    }
    return fuzzyRank(q, suggestions, MAX_OPTIONS);
  }, [query, suggestions, value]);
  const expanded = open && options.length > 0;

  const choose = (name: string) => {
    setQuery(name);
    onChange(name);
    setActive(0);
    setOpen(false);
  };

  const type = (text: string) => {
    setQuery(text);
    setActive(0);
    setOpen(true);
    onChange(freeText ? text : (suggestions.find((name) => same(name, text)) ?? ''));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && options.length > 0) {
      event.preventDefault();
      if (open) {
        setActive((i) => (i + 1) % options.length);
      }
      setOpen(true);
    } else if (event.key === 'ArrowUp' && options.length > 0) {
      event.preventDefault();
      setActive((i) => (i - 1 + options.length) % options.length);
    } else if (event.key === 'Enter' && expanded) {
      event.preventDefault();
      choose(options[active] ?? query);
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className='picker'>
      <input
        ref={ref}
        className='input'
        role='combobox'
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete='list'
        aria-activedescendant={expanded ? `${listId}-${active}` : undefined}
        aria-label='Working diagnosis'
        aria-invalid={invalid}
        aria-describedby={describedBy}
        value={query}
        placeholder={freeText ? 'One line' : 'Search the diagnoses'}
        autoComplete='off'
        onChange={(e) => type(e.target.value)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {expanded && (
        <div className='picker__list glass' id={listId} role='listbox' aria-label='Diagnoses'>
          {options.map((name, i) => (
            <div
              key={name}
              id={`${listId}-${i}`}
              role='option'
              tabIndex={-1}
              aria-selected={same(name, value)}
              className={i === active ? 'is-active' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(name);
              }}
              onMouseEnter={() => setActive(i)}>
              {name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
DiagnosisSelect.displayName = 'DiagnosisSelect';
