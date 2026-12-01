/**
 * Hauptgerüst: einfacher Hash-Router (#/seite), Theme, Navigation unten.
 */
import { useEffect, useState } from 'react';
import { stopSpeaking } from '../services/speech';
import { Player } from './Player';
import { useApp } from './store';
import { Home } from './pages/Home';
import { Onboarding } from './pages/Onboarding';
import { Gespraech } from './pages/Gespraech';
import { Freihand } from './pages/Freihand';
import { Spick } from './pages/Spick';
import { Fehler } from './pages/Fehler';
import { Fortschritt } from './pages/Fortschritt';
import { Einstellungen } from './pages/Einstellungen';
import { Einstufung } from './pages/Einstufung';

function useHash(): string {
  const [hash, setHash] = useState(window.location.hash.replace(/^#/, '') || '/');
  useEffect(() => {
    const on = () => { stopSpeaking(); setHash(window.location.hash.replace(/^#/, '') || '/'); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export function App() {
  const app = useApp();
  const path = useHash();

  useEffect(() => {
    const root = document.documentElement;
    const dark = app.settings.theme === 'dunkel' || (app.settings.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#14161f' : '#fff8f2');
  }, [app.settings.theme]);

  if (!app.loaded) return <div className="page center">Lädt …</div>;
  if (!app.profile && !path.startsWith('/profil')) return <Onboarding />;

  const [, seg, arg] = path.split('/');
  let page;
  switch (seg) {
    case '': page = <Home />; break;
    case 'lernen': page = <Player key={arg} />; break;
    case 'profil': page = <Onboarding />; break;
    case 'gespraech': page = <Gespraech />; break;
    case 'freihand': page = <Freihand />; break;
    case 'spick': page = <Spick key={arg} scenarioId={arg} />; break;
    case 'fehler': page = <Fehler />; break;
    case 'fortschritt': page = <Fortschritt />; break;
    case 'einstellungen': page = <Einstellungen />; break;
    case 'einstufung': page = <Einstufung key={arg} scenarioId={arg} />; break;
    default: page = <Home />;
  }
  const hideNav = seg === 'lernen' || seg === 'einstufung';
  return (
    <>
      <main className={hideNav ? '' : 'with-nav'}>{page}</main>
      {!hideNav && (
        <nav className="bottom-nav">
          <a href="#/" className={seg === '' ? 'on' : ''}><span>🏠</span>Lernen</a>
          <a href="#/freihand" className={seg === 'freihand' ? 'on' : ''}><span>🎧</span>Freihand</a>
          <a href="#/spick" className={seg === 'spick' ? 'on' : ''}><span>🏖️</span>Urlaub</a>
          <a href="#/fehler" className={seg === 'fehler' ? 'on' : ''}><span>🧩</span>Fehler</a>
          <a href="#/einstellungen" className={seg === 'einstellungen' ? 'on' : ''}><span>⚙️</span>Mehr</a>
        </nav>
      )}
    </>
  );
}
