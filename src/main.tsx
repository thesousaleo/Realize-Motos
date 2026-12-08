import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store';
import { MODO_ONLINE } from './online';
import App from './App';
import Acesso from './Acesso';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {MODO_ONLINE ? (
      <Acesso />
    ) : (
      <StoreProvider>
        <App />
      </StoreProvider>
    )}
  </StrictMode>,
);
