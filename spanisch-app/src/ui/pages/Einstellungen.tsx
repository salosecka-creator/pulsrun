/**
 * Einstellungen: Region, Niveau, Stimmen, Tempo, Antwortart, Freihand, Design, Sicherung.
 */
import { useEffect, useRef, useState } from 'react';
import type { AnswerMode } from '../../core/types';
import { exportAll, validateBackup } from '../../services/db';
import { preloadVariant } from '../../services/clips';
import { hasExactVoice, isIOS, isStandalone, Listener, loadVoices, recognitionSupported, speechLangFor, voicesFor } from '../../services/speech';
import { Btn, Card, go, Header, sayDe, sayEs } from '../components';
import { deleteReport, importBackup, resetEverything, saveSettings, setMicStatus, switchLanguage, useApp } from '../store';
import { LANG_ORDER, pack, PACKS } from '../../lang';
import { LevelPicker } from '../LevelPicker';

export function Einstellungen() {
  const app = useApp();
  const s = app.settings;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [msg, setMsg] = useState('');
  const [micTest, setMicTest] = useState<string>('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [preload, setPreload] = useState<string | null>(null);

  useEffect(() => { loadVoices().then(setVoices); }, []);
  const lang = speechLangFor(s.region);
  const L = pack();
  const esVoices = voices.length ? voicesFor(lang) : [];
  const deVoices = voices.length ? voicesFor('de-DE') : [];

  const doExport = async () => {
    const data = await exportAll();
    const json = JSON.stringify(data, null, 1);
    const name = `charla-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([json], name, { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    // Auf dem iPhone: Teilen-Menü („In Dateien sichern“)
    if (nav.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Charla-Sicherung' }); setMsg('Sicherung erstellt.'); return; } catch { /* abgebrochen */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setMsg('Sicherung heruntergeladen.');
  };

  const doImport = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (!validateBackup(data)) { setMsg('Das ist keine gültige Charla-Sicherung.'); return; }
      await importBackup(data);
      setMsg('Sicherung wiederhergestellt.');
    } catch { setMsg('Datei konnte nicht gelesen werden.'); }
  };

  const testRef = useRef<Listener | null>(null);
  const [testLog, setTestLog] = useState<string[]>([]);
  const [testing, setTesting] = useState(false);
  const testMic = () => {
    setTestLog([]);
    setMicTest(`Sag etwas auf ${L.ui.name}, z. B. „${L.ui.sample}“, dann auf „Stopp“ tippen.`);
    setTesting(true);
    const l = new Listener(lang, {
      onLog: (line) => setTestLog((x) => [...x, line]),
      onText: (t) => setMicTest(`Erkannt: „${t}“`),
      onPause: () => { l.stop(); },
      onDone: (t) => {
        setTesting(false);
        if (t) { setMicStatus('ok'); setMicTest(`Erkannt: „${t}“ ✓ Spracherkennung funktioniert.`); }
        else setMicTest('Nichts erkannt. Siehe Protokoll unten. Schick mir gern ein Bildschirmfoto davon.');
      },
      onUnavailable: (r) => { setTesting(false); setMicTest(`Nicht verfügbar: ${r}`); setMicStatus('nein'); },
    });
    testRef.current = l;
    l.start();
  };

  const region = L.regions.find((r) => r.id === s.region) ?? L.regions[0];
  return (
    <div className="page settings">
      <Header title="Einstellungen" back="#/ich" />

      <h3 className="group-h">Sprache</h3>
      <Card>
        <div className="choices wrap">
          {LANG_ORDER.map((id) => (
            <button key={id} className={`chip ${s.language === id ? 'on' : ''}`} onClick={() => switchLanguage(id)}>
              {PACKS[id].flag} {PACKS[id].ui.name}
            </button>
          ))}
        </div>
        {L.regions.length > 1 && (
          <div className="choices wrap">
            {L.regions.map((r) => (
              <button key={r.id} className={`chip ${s.region === r.id ? 'on' : ''}`} onClick={() => switchLanguage(L.id, r.id)}>
                {r.flag} {r.label}
              </button>
            ))}
          </div>
        )}
        <p className="muted small">
          {L.regions.length > 1 ? `Die Variante steuert Stimme, Wortschatz, Anrede und Lautschrift (${region.note}).` : `${L.ui.name}: ${region.note}.`}
          {' '}Jede Sprache hat ihren eigenen Lernstand. Profil, Punkte und Tagesserie gelten für alle.
        </p>
      </Card>

      <h3 className="group-h">Dein Niveau in {L.ui.name}</h3>
      <Card>
        <LevelPicker />
      </Card>

      <h3 className="group-h">Ton und Stimme</h3>
      <Card>
        <Toggle on={s.naturalVoice !== false} onChange={(v) => saveSettings({ naturalVoice: v })} title="Natürliche Stimme" sub="Aufnahmen von Muttersprachler-Stimmen statt Handystimme" />
        <Toggle on={s.sounds !== false} onChange={(v) => saveSettings({ sounds: v })} title="Töne" sub="Kurzer Ton bei richtig, fast richtig und am Ende einer Einheit" />
        <label>Sprechtempo der Handystimme: {Math.round(s.rate * 100)} %
          <input type="range" min={0.6} max={1.2} step={0.05} value={s.rate} onChange={(e) => saveSettings({ rate: parseFloat(e.target.value) })} />
        </label>
        <div className="row">
          <Btn kind="secondary" onClick={() => sayEs(L.ui.settingsSample)}>Probe {L.ui.name}</Btn>
          <Btn kind="ghost" onClick={() => sayDe('Die Rechnung, bitte.')}>Probe Deutsch</Btn>
        </div>
      </Card>

      <h3 className="group-h">Lernen</h3>
      <Card>
        <label>Tagesziel: {s.dailyGoal} Punkte (etwa {Math.max(1, Math.round(s.dailyGoal / 50))} {Math.round(s.dailyGoal / 50) > 1 ? 'Einheiten' : 'Einheit'})
          <input type="range" min={20} max={200} step={10} value={s.dailyGoal} onChange={(e) => saveSettings({ dailyGoal: parseInt(e.target.value, 10) })} />
        </label>
        <Toggle on={s.showAus === true} onChange={(v) => saveSettings({ showAus: v })} title="Lautschrift anzeigen" sub="Aussprache in deutscher Schreibweise unter jedem Satz" />
        <div className="field">Antworten am liebsten per</div>
        <div className="choices wrap">
          {([['mikro', 'Sprechen'], ['diktat', 'Tippen / Diktieren'], ['selbst', 'Selbst vergleichen']] as [AnswerMode, string][]).map(([m, label]) => (
            <button key={m} className={`chip ${s.answerMode === m ? 'on' : ''}`} onClick={() => saveSettings({ answerMode: m })}>{label}</button>
          ))}
        </div>
      </Card>

      <h3 className="group-h">Darstellung</h3>
      <Card>
        <div className="choices">
          {(['dunkel', 'hell', 'auto'] as const).map((t) => (
            <button key={t} className={`chip big ${s.theme === t ? 'on' : ''}`} onClick={() => saveSettings({ theme: t })}>{t === 'auto' ? 'Wie System' : t === 'hell' ? 'Hell' : 'Dunkel'}</button>
          ))}
        </div>
      </Card>

      <h3 className="group-h">Sicherung</h3>
      <Card>
        <p className="muted small">Dein Fortschritt liegt nur auf diesem Gerät. Sichere ihn ab und zu als Datei (z. B. in iCloud Drive).</p>
        <div className="row">
          <Btn onClick={doExport}>Sichern</Btn>
          <Btn kind="secondary" onClick={() => fileRef.current?.click()}>Wiederherstellen</Btn>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        {msg && <p className="ok-text">{msg}</p>}
      </Card>

      <details className="advanced">
        <summary>Erweitert</summary>
        <Card>
          <h3>Aufnahmen für unterwegs</h3>
          <p className="muted small">Lädt alle Aufnahmen dieser Variante, damit sie auch ohne Netz funktionieren. Sätze mit deinem Namen, Wohnort oder Alter und Merksätze aus Claude-Gesprächen liest die Handystimme vor.</p>
          <div className="row">
            <Btn kind="ghost" disabled={preload !== null && preload !== 'fertig'} onClick={async () => {
              setPreload('0 %');
              const n = await preloadVariant(`${s.language}-${s.region}`, (d, t) => setPreload(`${Math.round((d / t) * 100)} %`));
              await preloadVariant('de-de', () => {});
              setPreload(n ? 'fertig' : 'nicht verfügbar');
            }}>Aufnahmen laden</Btn>
            {preload && <span className="muted small">{preload === 'fertig' ? 'Alle Aufnahmen sind offline verfügbar.' : preload}</span>}
          </div>
        </Card>
        <Card>
          <h3>Handystimmen (Ersatz)</h3>
          <label>{L.ui.name}
            <select value={s.voices?.[s.region] ?? (s.region === 'mx' ? s.voiceMx : s.region === 'es' ? s.voiceEs : '') ?? ''} onChange={(e) => saveSettings({ voices: { ...(s.voices ?? {}), [s.region]: e.target.value } })}>
              <option value="">Automatisch</option>
              {esVoices.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
            </select>
          </label>
          <label>Deutsch
            <select value={s.voiceDe ?? ''} onChange={(e) => saveSettings({ voiceDe: e.target.value || undefined })}>
              <option value="">Automatisch</option>
              {deVoices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
            </select>
          </label>
          {voices.length > 0 && !hasExactVoice(lang) && <p className="warn">Auf diesem Gerät gibt es keine Stimme für {lang}. Eine ähnliche Stimme wird benutzt. Auf dem iPhone: Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen › {L.ui.name}.</p>}
          <p className="muted small">Bessere Handystimmen („Erweitert“/„Premium“) lassen sich auf dem iPhone kostenlos laden: Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen.</p>
        </Card>
        <Card>
          <h3>Spracherkennung</h3>
          <p className="muted small">In diesem Browser: {recognitionSupported() ? (app.micStatus === 'nein' ? 'vorhanden, aber zuletzt nicht erlaubt' : app.micStatus === 'ok' ? 'funktioniert' : 'vorhanden, noch nicht getestet') : 'nicht vorhanden'}.
            {isIOS() && isStandalone() && ' In der Homescreen-App kann die Erkennung je nach iOS-Version eingeschränkt sein.'}</p>
          {recognitionSupported() && !testing && <Btn kind="secondary" onClick={testMic}>Spracherkennung testen</Btn>}
          {testing && <Btn kind="primary" onClick={() => testRef.current?.stop()}>Stopp</Btn>}
          {app.micStatus === 'nein' && <button className="link" onClick={() => setMicStatus('unbekannt')}>Mikrofon wieder anbieten</button>}
          {micTest && <p>{micTest}</p>}
          {testLog.length > 0 && <pre className="mic-log">{testLog.join('\n')}</pre>}
        </Card>
        <Card>
          <h3>Freihand-Modus</h3>
          <label>Antwortpause ohne Spracherkennung: {s.freihandPause} Sekunden
            <input type="range" min={3} max={15} step={1} value={s.freihandPause} onChange={(e) => saveSettings({ freihandPause: parseInt(e.target.value, 10) })} />
          </label>
        </Card>
        {app.reports.length > 0 && (
          <Card>
            <h3>Gemeldete Sätze ({app.reports.length})</h3>
            <p className="muted small">Schick mir die Sicherungsdatei oder diese Liste, dann korrigiere ich die Sätze.</p>
            <ul className="error-list">
              {app.reports.map((r) => <li key={r.id}><b>{r.text}</b> <small className="muted">({r.sentenceId})</small>{r.comment && <div className="small">{r.comment}</div>}<button className="link small" onClick={() => deleteReport(r.id)}>löschen</button></li>)}
            </ul>
          </Card>
        )}
        <Card>
          <h3>Zurücksetzen</h3>
          {!confirmReset ? <Btn kind="ghost" onClick={() => setConfirmReset(true)}>Alles löschen …</Btn> : (
            <div>
              <p className="warn">Wirklich alle Daten löschen? Das lässt sich nur mit einer Sicherung rückgängig machen.</p>
              <div className="row">
                <Btn kind="ghost" onClick={() => setConfirmReset(false)}>Abbrechen</Btn>
                <Btn kind="danger" onClick={async () => { await resetEverything(); go('/'); }}>Ja, alles löschen</Btn>
              </div>
            </div>
          )}
        </Card>
      </details>
      <p className="muted small center">Charla · privat · ohne Server · Version 2</p>
    </div>
  );
}

/** Schalter mit Titel und kurzer Erklärung */
function Toggle({ on, onChange, title, sub }: { on: boolean; onChange: (v: boolean) => void; title: string; sub?: string }) {
  return (
    <button className="toggle-row" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="tr-text"><b>{title}</b>{sub && <small>{sub}</small>}</span>
      <span className={`switch ${on ? 'on' : ''}`}><i /></span>
    </button>
  );
}
