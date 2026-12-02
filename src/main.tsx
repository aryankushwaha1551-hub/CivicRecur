import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { App } from './ui/App.tsx';
import { PoliciesView } from './ui/views/PoliciesView.tsx';
import './ui/styles.css';

const path = window.location.pathname.replace(/\/$/u, '');
const policy = path === '/privacy' ? 'privacy' : path === '/terms' ? 'terms' : null;
if (policy) document.title = (policy === 'privacy' ? 'Privacy Policy' : 'Terms of Service') + ' | CivicRecur';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      {policy ? <PoliciesView page={policy} /> : <App />}
    </MotionConfig>
  </StrictMode>,
);
