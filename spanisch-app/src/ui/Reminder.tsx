/**
 * Tägliche Erinnerung: Abschnitt in den Einstellungen und einmaliges Angebot nach der ersten Einheit.
 */
import { useEffect, useState } from 'react';
import { pushSupport, reminderServer, testReminder } from '../services/reminder';
import { Btn, Card, Toggle } from './components';
import { Icon } from './icons';
import { dismissReminderOffer, setReminderTime, turnReminderOff, turnReminderOn, useApp } from './store';

const PRIVACY = 'Dafür merkt sich ein kleiner Server nur einen Zufallscode, die Uhrzeit, deine Zeitzone, die Sprache und deinen letzten Übungstag. Keine Namen, keine Lerninhalte.';

/** undefined = wird geladen, null = nicht eingerichtet oder offline */
function useServer(): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => { reminderServer().then(setUrl); }, []);
  return url;
}

export function ReminderSettings() {
  const r = useApp().reminder;
  const support = pushSupport();
  const server = useServer();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  if (support === 'install') return <p className="muted small">Erinnerungen gehen auf dem iPhone nur in der App vom Home-Bildschirm. Öffne Charla über das Symbol auf deinem Home-Bildschirm und schalte sie dort ein.</p>;
  if (support === 'nein') return <p className="muted small">Dieser Browser kann keine Mitteilungen empfangen. Auf dem iPhone braucht es iOS 16.4 oder neuer und die App vom Home-Bildschirm.</p>;
  if (server === undefined) return <p className="muted small">Einen Moment …</p>;
  if (server === null && !r.on) return <p className="muted small">Der Erinnerungsdienst ist noch nicht eingerichtet oder gerade nicht erreichbar.</p>;

  const toggle = async (v: boolean) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    if (v) {
      const err = await turnReminderOn();
      setMsg(err ? { text: err, ok: false } : { text: `Erinnerung ist an: täglich um ${r.time} Uhr, wenn du noch nicht geübt hast.`, ok: true });
    } else {
      await turnReminderOff();
    }
    setBusy(false);
  };

  const test = async () => {
    setBusy(true);
    const text = await testReminder(r);
    setMsg({ text, ok: text.startsWith('Testnachricht') });
    setBusy(false);
  };

  return (
    <>
      <Toggle on={r.on} disabled={busy} onChange={toggle} title="Tägliche Erinnerung" sub="Nur an Tagen, an denen du noch nicht geübt hast" />
      {r.on && (
        <>
          <label className="reminder-time">Uhrzeit
            <input type="time" value={r.time} onChange={(e) => { if (/^\d\d:\d\d$/.test(e.target.value)) setReminderTime(e.target.value); }} />
          </label>
          <Btn kind="ghost" disabled={busy} onClick={test}>Testnachricht senden</Btn>
        </>
      )}
      {!r.on && r.note && <p className="warn">{r.note}</p>}
      {msg && <p className={msg.ok ? 'ok-text' : 'warn'}>{msg.text}</p>}
      <p className="muted small">{PRIVACY}</p>
    </>
  );
}

/** Nach der ersten Einheit (Serien-Bildschirm): einmal fragen, ob Charla erinnern soll */
export function ReminderOffer() {
  const r = useApp().reminder;
  const server = useServer();
  const [phase, setPhase] = useState<'frage' | 'busy' | 'an'>('frage');
  const [err, setErr] = useState('');
  if (phase === 'frage' && (r.on || r.asked)) return null;
  if (pushSupport() !== 'ok' || !server) return null;

  if (phase === 'an') {
    return (
      <Card className="reminder-offer done">
        <Icon name="bell" />
        <div><b>Erinnerung ist an</b><div className="muted small">Täglich um {r.time} Uhr, nur wenn du noch nicht geübt hast. Uhrzeit ändern: Profil › Einstellungen.</div></div>
      </Card>
    );
  }
  const yes = async () => {
    setPhase('busy');
    setErr('');
    const e = await turnReminderOn();
    if (e) { setErr(e); setPhase('frage'); } else setPhase('an');
  };
  return (
    <Card className="reminder-offer">
      <Icon name="bell" />
      <div>
        <b>Soll Charla dich erinnern?</b>
        <div className="muted small">Täglich um {r.time} Uhr, aber nur, wenn du an dem Tag noch nicht geübt hast.</div>
        <div className="row nowrap">
          <Btn disabled={phase === 'busy'} onClick={yes}>Ja, erinnern</Btn>
          <Btn kind="ghost" disabled={phase === 'busy'} onClick={() => dismissReminderOffer()}>Nein, danke</Btn>
        </div>
        {err && <p className="warn small">{err}</p>}
      </div>
    </Card>
  );
}
