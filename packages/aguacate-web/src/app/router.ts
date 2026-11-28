import { useEffect, useState } from 'react';

export type Route =
  | { name: 'session' }
  | { name: 'feedback'; sessionId: string }
  | { name: 'history' }
  | { name: 'admin' }
  | { name: 'creator' }
  | { name: 'voice-lab' }
  | { name: 'feedback-lab' };

const parse = (hash: string): Route => {
  const [, first, second] = hash.replace(/^#/, '').split('/');
  if (first === 'feedback' && second) {
    return { name: 'feedback', sessionId: second };
  }
  if (first === 'history' || first === 'admin' || first === 'creator' || first === 'voice-lab' || first === 'feedback-lab') {
    return { name: first };
  }
  return { name: 'session' };
};

export const toHash = (route: Route): string =>
  route.name === 'feedback' ? `#/feedback/${route.sessionId}` : `#/${route.name === 'session' ? '' : route.name}`;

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
