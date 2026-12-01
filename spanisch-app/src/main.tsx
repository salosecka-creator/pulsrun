import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';
import { init } from './ui/store';
import { loadVoices } from './services/speech';
import './ui/styles.css';

// Offline-Fähigkeit: Service Worker registrieren, Updates werden automatisch geladen
registerSW({ immediate: true });

init();
loadVoices();
createRoot(document.getElementById('root')!).render(<App />);
