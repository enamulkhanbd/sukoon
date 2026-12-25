import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/ToastProvider';
import { initPwaUpdateService } from './services/pwaUpdate';
import './index.css';

initPwaUpdateService();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <Suspense fallback={<div className="min-h-dvh paper-frame" />}>
        <App />
      </Suspense>
    </ToastProvider>
  </StrictMode>
);
