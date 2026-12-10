import './style.css';
import { startApp } from './app';
import { showFatalError } from './ui';

const container = document.getElementById('app');
if (!container) {
  throw new Error('Missing #app container element.');
}

const appPromise = startApp(container);

appPromise.catch((error: unknown) => {
  showFatalError(container, error);
});

// Release GPU resources when Vite hot-replaces this module during development.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    appPromise.then((app) => app.dispose()).catch(() => undefined);
  });
}
