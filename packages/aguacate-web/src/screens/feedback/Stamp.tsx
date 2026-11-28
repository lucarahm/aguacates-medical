import { withElement } from './details';
import { formatTime } from './format';

export const turnId = (at: number) => `turn-${at}`;

/** Scrolls the transcript to the line at `at` and flashes it, opening the details first when they are closed. */
export const jumpToTurn = (at: number): void => {
  withElement(turnId(at), (el) => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('is-flash');
    // Forces a reflow so the animation restarts when the same line is clicked twice.
    void el.offsetWidth;
    el.classList.add('is-flash');
  });
};

/** A timestamp that jumps to its line in the transcript. */
export const Stamp = ({ at, plain = false }: { at: number; plain?: boolean }) => (
  <button
    type='button'
    className={`feedback-stamp feedback-stamp--link ${plain ? 'feedback-stamp--plain' : ''}`}
    onClick={() => jumpToTurn(at)}
    aria-label={`Show ${formatTime(at)} in the transcript`}>
    {formatTime(at)}
  </button>
);
