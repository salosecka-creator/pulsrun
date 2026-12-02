/**
 * Kurze Einführung „So lernst du mit Sprachpfad“ (nach dem Profil und jederzeit abrufbar).
 */
import { useState } from 'react';
import { Btn, go } from '../components';
import { Icon, type IconName } from '../icons';
import { setIntroSeen } from '../store';

const SLIDES: { icon: IconName; tone: string; title: string; text: string }[] = [
  { icon: 'mic', tone: 'coral', title: 'Du sprichst', text: 'In fast jeder Übung sagst du den Satz laut: Mikrofon antippen, sprechen, „Fertig“. Du siehst sofort, was verstanden wurde. Klappt das Mikrofon nicht, kannst du tippen.' },
  { icon: 'ear', tone: 'violet', title: 'Du verstehst echtes Englisch', text: 'Kellner, Kollegen und neue Bekannte reden in normalem Tempo, mit Kurzformen wie „gonna“. Du hörst zu und schreibst oder sprichst nach, was du verstanden hast. Jedes Wort kannst du antippen und nachschlagen.' },
  { icon: 'target', tone: 'coral', title: 'Was du kannst, überspringst du', text: 'Grundlagen schon drauf? Mit einem kurzen Test überspringst du einzelne Lektionen oder ganze Situationen. Du kannst sie auch ohne Test überspringen.' },
  { icon: 'repeat', tone: 'teal', title: 'Die App merkt sich alles', text: 'Fehler und schwierige Sätze kommen genau dann wieder, wenn du sie fast vergessen hättest. Jede Einheit beginnt mit deinen Fehlern vom letzten Mal.' },
  { icon: 'chat', tone: 'sun', title: 'Dann frei sprechen', text: 'Nach ein paar Lektionen übst du in der Claude-App ein echtes Gespräch zur Situation. Sprachpfad erstellt dir dafür eine Mission.' },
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
