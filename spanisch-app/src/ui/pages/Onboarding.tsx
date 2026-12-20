/**
 * Erster Start in 5 Bildschirmen: Sprache, Niveau, über dich, Arbeit und Alltag, Freizeit und Reisen.
 * Daraus werden persönliche Small-Talk-Sätze gebaut. Alles bleibt auf dem Gerät.
 */
import { useState } from 'react';
import { answerKey, profileQuestions } from '../../core/content';
import type { Profile } from '../../core/types';
import { Btn, go, ProgressBar, sayEs } from '../components';
import { Icon } from '../icons';
import { saveProfile, switchLanguage, useApp } from '../store';
import { LANG_ORDER, pack, PACKS } from '../../lang';
import { LevelPicker } from '../LevelPicker';


export function Onboarding() {
  const app = useApp();
  const [p, setP] = useState<Profile>(app.profile ?? { name: '', ciudad: '', edad: '', gender: 'm', answers: {}, extra: '' });
  const L = pack();
  const region = app.settings.region;
  // Beim Bearbeiten direkt zu „Über dich“ (Sprache und Niveau stehen in den Einstellungen)
  const first = app.profile ? 2 : 0;
  const [step, setStep] = useState(first);
  const total = 5;
  const editing = !!app.profile;
  const questions = profileQuestions();
  /** Arbeit und Alltag auf Bildschirm 3, der Rest auf Bildschirm 4 */
  const split = Math.min(3, questions.length);

  const setAnswer = (qid: string, oid: string, multi: boolean) => {
    const key = answerKey(qid);
    const cur = p.answers[key] ?? [];
    const next = multi ? (cur.includes(oid) ? cur.filter((x) => x !== oid) : [...cur, oid]) : [oid];
    setP({ ...p, answers: { ...p.answers, [key]: next } });
  };

  const finish = async () => {
    await saveProfile(p);
    go(editing ? '/ich' : '/');
  };

  const questionBlock = (q: (typeof questions)[number]) => (
    <div key={q.id} className="q-block">
      <h3>{q.question}{q.multi && <small className="muted"> (mehrere möglich)</small>}</h3>
      <div className="choices wrap">
        {q.options.map((o) => (
          <button key={o.id} className={`chip ${(p.answers[answerKey(q.id)] ?? []).includes(o.id) ? 'on' : ''}`} onClick={() => setAnswer(q.id, o.id, q.multi)}>{o.label}</button>
        ))}
      </div>
    </div>
  );

  let body;
  if (step === 0) {
    body = (
      <>
        <h1>Willkommen bei Charla!</h1>
        <p>Hier lernst du nur Sätze, die du im Urlaub und Alltag wirklich brauchst. Sprechen und Verstehen stehen im Mittelpunkt.</p>
        <p>Welche Sprache möchtest du lernen? (Später jederzeit umstellbar.)</p>
        <div className="choices stack">
          {LANG_ORDER.map((id) => (
            <button key={id} className={`chip big ${app.settings.language === id ? 'on' : ''}`} onClick={() => switchLanguage(id)}>{PACKS[id].flag} {PACKS[id].ui.name}</button>
          ))}
        </div>
        {L.regions.length > 1 ? (
          <>
            <p>Welche Variante?</p>
            <div className="choices">
              {L.regions.map((r) => (
                <button key={r.id} className={`chip big ${region === r.id ? 'on' : ''}`} onClick={async () => { await switchLanguage(L.id, r.id); sayEs(L.ui.sample); }}>{r.flag} {r.label}</button>
              ))}
            </div>
          </>
        ) : (
          <div className="choices">
            <button className="chip big" onClick={() => sayEs(L.ui.sample)}>🔊 Hörprobe {L.ui.name}</button>
          </div>
        )}
        <p className="muted">Antippen spielt eine Hörprobe ab. Kein Ton? Stummschalter am iPhone prüfen.</p>
      </>
    );
  } else if (step === 1) {
    body = (
      <>
        <h1>Wie gut kannst du schon {L.ui.name}?</h1>
        <p className="muted">Danach richtet sich, wo du einsteigst. Später jederzeit in den Einstellungen änderbar.</p>
        <LevelPicker />
      </>
    );
  } else if (step === 2) {
    body = (
      <>
        <h1>Über dich</h1>
        <label>Vorname<input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="z. B. Tom" /></label>
        <label>Wohnort<input value={p.ciudad} onChange={(e) => setP({ ...p, ciudad: e.target.value })} placeholder="z. B. Hamburg" /></label>
        <p className="muted small">Einfach den deutschen Namen eintragen. Manche Städte haben eigene Namen (Spanisch: Múnich, Colonia; Portugiesisch: Munique, Colónia; Italienisch: Monaco di Baviera, Colonia).</p>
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
  } else if (step === 3) {
    body = (
      <>
        <h1>Arbeit und Alltag</h1>
        <p className="muted">Daraus entstehen Sätze, mit denen du im Small Talk von dir erzählst.</p>
        {questions.slice(0, split).map(questionBlock)}
      </>
    );
  } else {
    body = (
      <>
        <h1>Freizeit und Reisen</h1>
        {questions.slice(split).map(questionBlock)}
        <div className="q-block">
          <h3>Noch etwas? <small className="muted">(optional)</small></h3>
          <p className="muted small">Was sollte dein Gesprächspartner in der Claude-App noch über dich wissen? Deutsch reicht.</p>
          <textarea rows={3} value={p.extra} onChange={(e) => setP({ ...p, extra: e.target.value })} placeholder="z. B. Im Mai fliege ich in den Urlaub. Ich mache Kraftsport und mag Rooftop-Bars." />
        </div>
      </>
    );
  }

  return (
    <div className="page onboarding">
      <div className="ob-top">
        {step > first ? <button className="close" aria-label="Zurück" onClick={() => setStep(step - 1)}><Icon name="back" size={26} /></button>
          : editing ? <button className="close" aria-label="Abbrechen" onClick={() => go('/ich')}><Icon name="x" size={26} /></button> : <span className="close" />}
        <ProgressBar value={step - first + 1} max={total - first} tone="teal" />
      </div>
      <div className="ob-body">{body}</div>
      <div className="bottom-bar"><div className="bottom-bar-inner">
        {step < total - 1 ? <Btn big disabled={step === 1 && !app.settings.selfLevel?.[L.id]} onClick={() => setStep(step + 1)}>Weiter</Btn> : <Btn big onClick={finish}>{editing ? 'Speichern' : 'Fertig'}</Btn>}
      </div></div>
    </div>
  );
}
