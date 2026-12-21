/**
 * Kurze Einführung „So lernst du mit Charla“ (nach dem Profil und jederzeit abrufbar).
 */
import { useState } from 'react';
import { Btn, go } from '../components';
import { Icon, type IconName } from '../icons';
import { setIntroSeen } from '../store';

const SLIDES: { icon: IconName; tone: string; title: string; text: string }[] = [
  { icon: 'mic', tone: 'coral', title: 'Du sprichst', text: 'In fast jeder Übung sagst du den Satz laut: Mikrofon antippen und sprechen. Stimmt der Satz, geht es von selbst weiter. Sonst tippst du auf „Fertig“ und siehst, was verstanden wurde. Klappt das Mikrofon nicht, kannst du tippen.' },
  { icon: 'ear', tone: 'violet', title: 'Du verstehst echte Antworten', text: 'Kellner, Passanten und neue Bekannte reden in normalem Tempo. Du lernst, sie zu verstehen. Jedes Wort kannst du antippen und nachschlagen.' },
  { icon: 'repeat', tone: 'teal', title: 'Die App merkt sich alles', text: 'Jede Einheit bleibt bei einem Thema und wird von leicht nach schwer anspruchsvoller. Zwischendurch kommt eine kurze Wiederholung mit Sätzen, die noch wackeln, genau dann, wenn du sie fast vergessen hättest.' },
  { icon: 'chat', tone: 'sun', title: 'Dann frei sprechen', text: 'Nach ein paar Lektionen übst du in der Claude-App ein echtes Gespräch zur Situation. Charla erstellt dir dafür eine Mission.' },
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
