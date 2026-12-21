/**
 * Kurze Einführung „So lernst du mit Charla“ (nach dem Profil und jederzeit abrufbar).
 */
import { useState } from 'react';
import { Btn, go } from '../components';
import { Icon, type IconName } from '../icons';
import { setIntroSeen } from '../store';

const SLIDES: { icon: IconName; tone: string; title: string; text: string }[] = [
  { icon: 'mic', tone: 'coral', title: 'Du sprichst', text: 'Mikrofon antippen, Satz sagen. Stimmt er, geht es von selbst weiter. Ohne Mikrofon kannst du auch tippen.' },
  { icon: 'ear', tone: 'violet', title: 'Du verstehst echte Antworten', text: 'Kellner, Passanten und neue Bekannte reden in normalem Tempo. Jedes Wort lässt sich antippen und nachschlagen.' },
  { icon: 'repeat', tone: 'teal', title: 'Die App merkt sich alles', text: 'Jede Einheit bleibt bei einem Thema und steigert sich von leicht nach schwer. Was noch wackelt, kommt kurz vor dem Vergessen zurück.' },
  { icon: 'chat', tone: 'sun', title: 'Dann frei sprechen', text: 'Nach ein paar Lektionen führst du in der Claude-App ein echtes Gespräch zur Situation. Charla gibt dir die Mission dazu.' },
];

export function Einfuehrung() {
  const [i, setI] = useState(0);
  const sl = SLIDES[i];
  const done = () => { setIntroSeen(true); go('/'); };
  return (
    <div className="intro">
      <div>
        <div className="dots">{SLIDES.map((_, k) => <span key={k} className={k <= i ? 'on' : ''} />)}</div>
        <div className={`intro-art ic-${sl.tone}`}><Icon name={sl.icon} size={56} /></div>
        <h1>{sl.title}</h1>
        <p>{sl.text}</p>
      </div>
      <div>
        {i < SLIDES.length - 1 ? <Btn big onClick={() => setI(i + 1)}>Weiter</Btn> : <Btn big onClick={done}>Los geht's</Btn>}
        {i < SLIDES.length - 1 && <button className="link muted" style={{ width: '100%' }} onClick={done}>Überspringen</button>}
      </div>
    </div>
  );
}
