import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Only show keyboard focus rings when the user navigates via keyboard, never on mouse click
const rootEl = document.documentElement;
window.addEventListener(
  'keydown',
  (e) => {
    if (
      e.key === 'Tab' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight'
    ) {
      rootEl.dataset.inputMode = 'keyboard';
    }
  },
  true
);
window.addEventListener(
  'pointerdown',
  () => {
    delete rootEl.dataset.inputMode;
  },
  true
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
