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
import { Einfuehrung } from './pages/Einfuehrung';
import { Ueben } from './pages/Ueben';
import { Ich } from './pages/Ich';
import { Icon } from './icons';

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
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#131315' : '#f6f4f0');
  }, [app.settings.theme]);

  if (!app.loaded) return <div className="page center">Lädt …</div>;
  if (!app.profile && !path.startsWith('/profil')) return <Onboarding />;
  if (!app.introSeen && !path.startsWith('/profil')) return <Einfuehrung />;

  const [, seg, arg, arg2] = path.split('/');
  let page;
  switch (seg) {
    case '': page = <Home />; break;
    case 'lernen': page = <Player key={arg} />; break;
    case 'profil': page = <Onboarding />; break;
    case 'gespraech': page = <Gespraech key={`${arg}/${arg2}`} scenarioId={arg} lessonId={arg2} />; break;
    case 'einfuehrung': page = <Einfuehrung />; break;
    case 'freihand': page = <Freihand />; break;
    case 'spick': page = <Spick key={arg} scenarioId={arg} />; break;
    case 'fehler': page = <Fehler />; break;
    case 'fortschritt': page = <Fortschritt />; break;
    case 'ueben': page = <Ueben />; break;
    case 'ich': page = <Ich />; break;
    case 'einstellungen': page = <Einstellungen />; break;
    case 'einstufung': page = <Einstufung key={`${arg}-${arg2 ?? ''}`} scenarioId={arg} lessonId={arg2} />; break;
    default: page = <Home />;
  }
  const hideNav = seg === 'lernen' || seg === 'einstufung' || seg === 'einfuehrung';
  const tab = seg === '' ? 'lernen'
    : ['ueben', 'fehler', 'freihand', 'gespraech'].includes(seg) ? 'ueben'
    : seg === 'spick' ? 'spick'
    : ['ich', 'fortschritt', 'einstellungen', 'profil'].includes(seg) ? 'ich' : '';
  return (
    <>
      <main className={hideNav ? '' : 'with-nav'}>{page}</main>
      {!hideNav && (
        <nav className="bottom-nav">
          <a href="#/" className={tab === 'lernen' ? 'on' : ''}><span className="nav-ic"><Icon name="path" size={24} /></span>Lernen</a>
          <a href="#/ueben" className={tab === 'ueben' ? 'on' : ''}><span className="nav-ic"><Icon name="dumbbell" size={24} /></span>Üben</a>
          <a href="#/spick" className={tab === 'spick' ? 'on' : ''}><span className="nav-ic"><Icon name="book" size={24} /></span>Spickzettel</a>
          <a href="#/ich" className={tab === 'ich' ? 'on' : ''}><span className="nav-ic"><Icon name="user" size={24} /></span>Profil</a>
        </nav>
      )}
    </>
  );
}
