/**
 * Erster Start: kurze Fragen zu dir. Daraus werden persönliche Small-Talk-Sätze gebaut.
 * Alles bleibt auf dem Gerät.
 */
import { useState } from 'react';
import { PROFILE_QUESTIONS } from '../../core/content';
import type { Profile, Region } from '../../core/types';
import { Btn, Card, go, sayEn } from '../components';
import { saveProfile, saveSettings, useApp } from '../store';


export function Onboarding() {
  const app = useApp();
  const [p, setP] = useState<Profile>(app.profile ?? { name: '', ciudad: '', edad: '', gender: 'm', answers: {}, extra: '' });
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
        <h1>Welcome to Sprachpfad! 👋</h1>
        <p>Hier lernst du Englisch so, wie es im Alltag wirklich gesprochen wird. <b>Hören und Sprechen</b> stehen im Mittelpunkt, nicht Vokabeln pauken.</p>
        <p>Welches Englisch möchtest du hören? (Später umstellbar.)</p>
        <div className="choices">
          <button className={`chip big ${region === 'us' ? 'on' : ''}`} onClick={() => { setRegion('us'); saveSettings({ region: 'us' }).then(() => sayEn('Hey, how are you doing?')); }}>🇺🇸 Amerikanisch</button>
          <button className={`chip big ${region === 'uk' ? 'on' : ''}`} onClick={() => { setRegion('uk'); saveSettings({ region: 'uk' }).then(() => sayEn('Hiya, you alright?')); }}>🇬🇧 Britisch</button>
        </div>
        <p className="muted">Antippen spielt eine Hörprobe ab. Kein Ton? Stummschalter am iPhone prüfen.</p>
      </>
    );
  } else if (step === 1) {
    body = (
      <>
        <h1>Über dich</h1>
        <p className="muted small">Daraus baut die App Sätze über dich, zum Beispiel „My name is …“. Alles bleibt auf deinem Handy.</p>
        <label>Vorname<input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="z. B. Max" /></label>
        <label>Wohnort<input value={p.ciudad} onChange={(e) => setP({ ...p, ciudad: e.target.value })} placeholder="z. B. Munich oder Hamburg" /></label>
        <p className="muted small">Manche Städte haben englische Namen: Munich (München), Cologne (Köln), Nuremberg (Nürnberg). Sonst einfach den deutschen Namen.</p>
        <label>Alter (optional)<input inputMode="numeric" value={p.edad} onChange={(e) => setP({ ...p, edad: e.target.value.replace(/\D/g, '') })} /></label>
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
        <textarea rows={4} value={p.extra} onChange={(e) => setP({ ...p, extra: e.target.value })} placeholder="z. B. Ich möchte Serien ohne Untertitel verstehen. Ich arbeite im Lager und mag Fußball und Gaming." />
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
