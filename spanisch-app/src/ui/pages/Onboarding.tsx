/**
 * Erster Start: kurze Fragen zu dir. Daraus werden persönliche Small-Talk-Sätze gebaut.
 * Alles bleibt auf dem Gerät.
 */
import { useState } from 'react';
import { PROFILE_QUESTIONS } from '../../core/content';
import type { Profile, Region } from '../../core/types';
import { Btn, Card, go, sayEs } from '../components';
import { saveProfile, saveSettings, useApp } from '../store';

/** Vorbelegung (aus deinen Angaben im Gespräch, jederzeit änderbar) */
const DEFAULT_ANSWERS: Record<string, string[]> = { beruf: ['controller'], hobbys: ['gym', 'reisen', 'feiern'] };

export function Onboarding() {
  const app = useApp();
  const [p, setP] = useState<Profile>(app.profile ?? { name: '', ciudad: '', edad: '', gender: 'm', answers: DEFAULT_ANSWERS, extra: '' });
  const [region, setRegion] = useState<Region>(app.settings.region);
  const [step, setStep] = useState(0);
  const total = 2 + PROFILE_QUESTIONS.length + 1;

  const setAnswer = (qid: string, oid: string, multi: boolean) => {
    const cur = p.answers[qid] ?? [];
    const next = multi ? (cur.includes(oid) ? cur.filter((x) => x !== oid) : [...cur, oid]) : [oid];
    setP({ ...p, answers: { ...p.answers, [qid]: next } });
  };

  const finish = async () => {
    await saveSettings({ region });
    await saveProfile(p);
    go('/');
  };

  let body;
  if (step === 0) {
    body = (
      <>
        <h1>¡Bienvenido a Charla!</h1>
        <p>Hier lernst du nur Sätze, die du im Urlaub und Alltag wirklich brauchst. Sprechen und Verstehen stehen im Mittelpunkt.</p>
        <p>Welches Spanisch möchtest du lernen? (Später umstellbar.)</p>
        <div className="choices">
          <button className={`chip big ${region === 'es' ? 'on' : ''}`} onClick={() => { setRegion('es'); sayEs('¡Hola! ¿Qué tal?'); }}>🇪🇸 Spanien</button>
          <button className={`chip big ${region === 'mx' ? 'on' : ''}`} onClick={() => { setRegion('mx'); sayEs('¡Hola! ¿Qué tal?'); }}>🇲🇽 Mexiko</button>
        </div>
        <p className="muted">Antippen spielt eine Hörprobe ab. Kein Ton? Stummschalter am iPhone prüfen.</p>
      </>
    );
  } else if (step === 1) {
    body = (
      <>
        <h1>Über dich</h1>
        <label>Vorname<input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="z. B. Tom" /></label>
        <label>Wohnort<input value={p.ciudad} onChange={(e) => setP({ ...p, ciudad: e.target.value })} placeholder="z. B. Hamburgo" /></label>
        <p className="muted small">Tipp: Viele deutsche Städte haben spanische Namen (Múnich, Colonia, Hamburgo). Sonst einfach den deutschen Namen.</p>
        <label>Alter (optional)<input inputMode="numeric" value={p.edad} onChange={(e) => setP({ ...p, edad: e.target.value.replace(/\D/g, '') })} /></label>
        <div className="field">
          <span>Deine Ich-Sätze in der Form für</span>
          <div className="choices">
            <button className={`chip ${p.gender === 'm' ? 'on' : ''}`} onClick={() => setP({ ...p, gender: 'm' })}>Mann (cansado)</button>
            <button className={`chip ${p.gender === 'f' ? 'on' : ''}`} onClick={() => setP({ ...p, gender: 'f' })}>Frau (cansada)</button>
          </div>
        </div>
      </>
    );
  } else if (step < total - 1) {
    const q = PROFILE_QUESTIONS[step - 2];
    body = (
      <>
        <h1>{q.question}</h1>
        {q.multi && <p className="muted">Mehrere möglich.</p>}
        <div className="choices wrap">
          {q.options.map((o) => (
            <button key={o.id} className={`chip ${(p.answers[q.id] ?? []).includes(o.id) ? 'on' : ''}`} onClick={() => setAnswer(q.id, o.id, q.multi)}>{o.label}</button>
          ))}
        </div>
      </>
    );
  } else {
    body = (
      <>
        <h1>Noch etwas?</h1>
        <p>Was sollte dein Gesprächspartner in der Claude-App noch über dich wissen? (optional, Deutsch reicht)</p>
        <textarea rows={4} value={p.extra} onChange={(e) => setP({ ...p, extra: e.target.value })} placeholder="z. B. Ich fliege im Mai nach Mexiko-Stadt. Ich trainiere Kraftsport, mag Techno und Rooftop-Bars." />
      </>
    );
  }

  return (
    <div className="page onboarding">
      <div className="dots">{Array.from({ length: total }, (_, i) => <span key={i} className={i <= step ? 'on' : ''} />)}</div>
      <Card>{body}</Card>
      <div className="row between">
        {step > 0 ? <Btn kind="ghost" onClick={() => setStep(step - 1)}>Zurück</Btn> : <span />}
        {step < total - 1 ? <Btn big onClick={() => setStep(step + 1)}>Weiter</Btn> : <Btn big onClick={finish}>Fertig</Btn>}
      </div>
    </div>
  );
}
