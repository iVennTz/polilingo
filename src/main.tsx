import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { AppProvider, OpenOnStart, startFrom } from './app/store';
import { loadContent } from './content/load';
import { openStore } from './storage/db';
import './styles/tokens.css';
import './styles/base.css';

async function main() {
  const { store, initial } = await startFrom(await openStore());
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProvider store={store} content={loadContent()} initial={initial}>
        <OpenOnStart />
        <App />
      </AppProvider>
    </StrictMode>,
  );
}

void main();
