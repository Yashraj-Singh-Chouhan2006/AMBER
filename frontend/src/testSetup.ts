import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';

// jsdom does not implement scrolling; route navigation calls scrollTo(0, 0).
Object.defineProperty(window, 'scrollTo', {
  value: () => undefined,
  writable: true,
});

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});
