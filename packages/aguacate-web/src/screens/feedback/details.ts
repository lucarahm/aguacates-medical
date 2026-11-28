const OPEN_EVENT = 'feedback:open-details';

/** Asks the page to open its "More details" part, for example when a link points at something inside it. */
export const requestDetails = (): void => {
  window.dispatchEvent(new Event(OPEN_EVENT));
};

export const onDetailsRequested = (listener: () => void): (() => void) => {
  window.addEventListener(OPEN_EVENT, listener);
  return () => window.removeEventListener(OPEN_EVENT, listener);
};

/**
 * Runs `action` with the element once it exists. An element inside the collapsed details is not on the page yet, so the details
 * are opened and the element is waited for over a few frames.
 */
export const withElement = (id: string, action: (el: HTMLElement) => void): void => {
  const found = document.getElementById(id);
  if (found) {
    action(found);
    return;
  }
  requestDetails();
  let frames = 0;
  const wait = () => {
    const el = document.getElementById(id);
    if (el) {
      action(el);
    } else if (frames++ < 20) {
      requestAnimationFrame(wait);
    }
  };
  requestAnimationFrame(wait);
};
