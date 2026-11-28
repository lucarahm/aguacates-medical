import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { DevVoiceSession } from './DevVoiceSession';

import '../styles/globals.css';

const root = document.getElementById('root');

if (root) {
  createRoot(root).render(
    <StrictMode>
      <DevVoiceSession />
    </StrictMode>,
  );
}
