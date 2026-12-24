import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { DebugBridge } from './app/DebugBridge';
import { AppProvider, OpenOnStart, startFrom } from './app/store';
import { loadContent } from './content/load';
import { openStore } from './storage/db';
import './styles/tokens.css';
import './styles/base.css';

async function main() {
  const { store, initial } = await startFrom(await openStore());
  // Sin la bandera no queda nada expuesto en `window`.
  const debug = new URLSearchParams(location.search).get('debug') === '1';
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProvider store={store} content={loadContent()} initial={initial}>
        <OpenOnStart />
        {debug && <DebugBridge />}
        <App />
      </AppProvider>
    </StrictMode>,
  );
}

void main();
