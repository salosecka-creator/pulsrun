/**
 * Einstellungen: Region, Stimmen, Tempo, Antwortart, Freihand, Design, Sicherung.
 */
import { useEffect, useRef, useState } from 'react';
import type { AnswerMode } from '../../core/types';
import { exportAll, validateBackup } from '../../services/db';
import { preloadVariant } from '../../services/clips';
import { hasExactVoice, isIOS, isStandalone, Listener, loadVoices, recognitionSupported, speechLangFor, voicesFor } from '../../services/speech';
import { Btn, Card, go, Header, sayDe, sayEs } from '../components';
import { deleteReport, importBackup, resetEverything, saveSettings, setMicStatus, switchLanguage, useApp } from '../store';
import { LANG_ORDER, pack, PACKS } from '../../lang';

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

  return (
    <div className="page settings">
      <Header title="Einstellungen" />

      <Card>
        <h3>Sprache</h3>
        <div className="choices wrap">
          {LANG_ORDER.map((id) => (
            <button key={id} className={`chip ${s.language === id ? 'on' : ''}`} onClick={() => switchLanguage(id)}>
              {PACKS[id].flag} {PACKS[id].ui.name}
            </button>
          ))}
        </div>
        <p className="muted small">Jede Sprache hat ihren eigenen Lernstand. Profil, Punkte und Tagesserie gelten für alle.</p>
        <h3>Variante</h3>
        <div className="choices">
          {L.regions.map((r) => (
            <button key={r.id} className={`chip ${s.region === r.id ? 'on' : ''}`} onClick={() => switchLanguage(L.id, r.id)}>
              {r.flag} {r.label}
            </button>
          ))}
        </div>
        <p className="muted small">Steuert Stimme, Wortschatz, Anrede und Lautschrift ({(L.regions.find((r) => r.id === s.region) ?? L.regions[0]).note}).</p>
        {voices.length > 0 && !hasExactVoice(lang) && <p className="warn">Auf diesem Gerät gibt es keine Stimme für {lang}. Eine ähnliche Stimme wird benutzt. Auf dem iPhone: Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen › {L.ui.name}.</p>}
      </Card>

      <Card>
        <h3>Stimmen und Tempo</h3>
        <label className="check inline">
          <input type="checkbox" checked={s.naturalVoice !== false} onChange={() => saveSettings({ naturalVoice: s.naturalVoice === false })} />
          Natürliche Stimme (Aufnahmen von Muttersprachler-Stimmen)
        </label>
        <p className="muted small">Fast alle Sätze sind als natürliche Aufnahme hinterlegt. Sätze mit deinem Namen, Wohnort oder Alter, einzelne Wörter und Merksätze aus Claude-Gesprächen liest die Handystimme vor.</p>
        {s.naturalVoice !== false && (
          <div className="row">
            <Btn kind="ghost" disabled={preload !== null && preload !== 'fertig'} onClick={async () => {
              setPreload('0 %');
              const n = await preloadVariant(`${s.language}-${s.region}`, (d, t) => setPreload(`${Math.round((d / t) * 100)} %`));
              setPreload(n ? 'fertig' : 'nicht verfügbar');
            }}>Aufnahmen für unterwegs laden</Btn>
            {preload && <span className="muted small">{preload === 'fertig' ? 'Alle Aufnahmen sind offline verfügbar.' : preload}</span>}
          </div>
        )}
        <label>Handystimme für {L.ui.name} (Ersatz)
          <select value={s.voices?.[s.region] ?? (s.region === 'mx' ? s.voiceMx : s.region === 'es' ? s.voiceEs : '') ?? ''} onChange={(e) => saveSettings({ voices: { ...(s.voices ?? {}), [s.region]: e.target.value } })}>
            <option value="">Automatisch</option>
            {esVoices.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
          </select>
        </label>
        <label>Deutsche Stimme (Freihand)
          <select value={s.voiceDe ?? ''} onChange={(e) => saveSettings({ voiceDe: e.target.value || undefined })}>
            <option value="">Automatisch</option>
            {deVoices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
          </select>
        </label>
        <label>Sprechtempo: {Math.round(s.rate * 100)} %
          <input type="range" min={0.6} max={1.2} step={0.05} value={s.rate} onChange={(e) => saveSettings({ rate: parseFloat(e.target.value) })} />
        </label>
        <div className="row">
          <Btn kind="secondary" onClick={() => sayEs(L.ui.settingsSample)}>Probe {L.ui.name}</Btn>
          <Btn kind="ghost" onClick={() => sayDe('Die Rechnung, bitte.')}>Probe Deutsch</Btn>
        </div>
        <p className="muted small">Tipp: Bessere Stimmen („Erweitert“/„Premium“) lassen sich auf dem iPhone kostenlos laden: Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen.</p>
      </Card>

      <Card>
        <h3>Antworten</h3>
        <div className="choices wrap">
          {([['mikro', '🎤 Sprechen (Mikrofon)'], ['diktat', '⌨️ Tippen / Diktieren'], ['selbst', '👂 Selbst vergleichen']] as [AnswerMode, string][]).map(([m, label]) => (
            <button key={m} className={`chip ${s.answerMode === m ? 'on' : ''}`} onClick={() => saveSettings({ answerMode: m })}>{label}</button>
          ))}
        </div>
        <p className="muted small">Spracherkennung in diesem Browser: {recognitionSupported() ? (app.micStatus === 'nein' ? 'vorhanden, aber zuletzt nicht erlaubt' : app.micStatus === 'ok' ? 'funktioniert' : 'vorhanden, noch nicht getestet') : 'nicht vorhanden'}.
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

      <Card>
        <h3>Ziele und Design</h3>
        <label>Tagesziel: {s.dailyGoal} Punkte
          <input type="range" min={20} max={200} step={10} value={s.dailyGoal} onChange={(e) => saveSettings({ dailyGoal: parseInt(e.target.value, 10) })} />
        </label>
        <div className="choices">
          {(['auto', 'hell', 'dunkel'] as const).map((t) => (
            <button key={t} className={`chip ${s.theme === t ? 'on' : ''}`} onClick={() => saveSettings({ theme: t })}>{t === 'auto' ? 'Wie System' : t === 'hell' ? 'Hell' : 'Dunkel'}</button>
          ))}
        </div>
      </Card>

      <Card>
        <h3>Profil</h3>
        <Btn kind="secondary" onClick={() => go('/profil')}>Profil bearbeiten</Btn>
      </Card>

      <Card>
        <h3>Sicherung</h3>
        <p className="muted small">Dein Fortschritt liegt nur auf diesem Gerät. Sichere ihn ab und zu als Datei (z. B. in iCloud Drive).</p>
        <div className="row">
          <Btn onClick={doExport}>Sichern (Export)</Btn>
          <Btn kind="secondary" onClick={() => fileRef.current?.click()}>Wiederherstellen</Btn>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        {msg && <p className="ok-text">{msg}</p>}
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
      <p className="muted small center">Charla · privat · ohne Server · Version 1</p>
    </div>
  );
}
