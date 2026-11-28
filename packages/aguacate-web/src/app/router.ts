import { useEffect, useState } from 'react';

export type Route =
  | { name: 'session' }
  | { name: 'feedback'; sessionId: string }
  | { name: 'history' }
  | { name: 'admin' }
  | { name: 'creator' }
  | { name: 'patient'; code: string }
  | { name: 'voice-lab' }
  | { name: 'feedback-lab' };

const parse = (hash: string): Route => {
  const [, first, second] = hash.replace(/^#/, '').split('/');
  if (first === 'feedback' && second) {
    return { name: 'feedback', sessionId: second };
  }
  if (first === 'p' && second && /^\d{8}$/.test(second)) {
    return { name: 'patient', code: second };
  }
  if (first === 'history' || first === 'admin' || first === 'creator' || first === 'voice-lab' || first === 'feedback-lab') {
    return { name: first };
  }
  return { name: 'session' };
};

export const toHash = (route: Route): string => {
  if (route.name === 'feedback') {
    return `#/feedback/${route.sessionId}`;
  }
  if (route.name === 'patient') {
    return `#/p/${route.code}`;
  }
  return `#/${route.name === 'session' ? '' : route.name}`;
};

/** A link that starts exactly this patient, for anyone, signed in or not. */
export const patientLink = (code: string): string => `${window.location.origin}${window.location.pathname}${toHash({ name: 'patient', code })}`;

export const navigate = (route: Route): void => {
  window.location.hash = toHash(route);
};

export const useRoute = (): Route => {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
};
