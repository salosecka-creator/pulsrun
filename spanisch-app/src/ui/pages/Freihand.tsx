/**
 * Freihand-Modus: Die App liest vor, du antwortest laut, die Lösung wird vorgelesen.
 * Ohne Tippen und ohne Hinschauen. Der Bildschirm bleibt an (sonst stoppt iOS die App),
 * wird aber fast schwarz. Sprachbefehle je Sprache, z. B. „listo“/„pronto“ (fertig), „repite“/„repete“ (nochmal).
 */
import { useEffect, useRef, useState } from 'react';
import { compareAnswer, detectCommand } from '../../core/match';
import { gradeFromResult, isLearned } from '../../core/srs';
import type { Sentence } from '../../core/types';
import { shuffle } from '../../core/session';
import { keepScreenOn, speechLangFor, Listener, recognitionSupported, stopSpeaking, wait } from '../../services/speech';
import { Btn, Card, Header, sayDe, sayEs } from '../components';
import { getState, recordPractice, setMicStatus, useApp, useContent } from '../store';
import { dueCards } from '../../core/srs';
import { pack } from '../../lang';

type Status = 'bereit' | 'laeuft' | 'pause' | 'ende';

export function Freihand() {
  const app = useApp();
  const content = useContent();
  const [status, setStatus] = useState<Status>('bereit');
  const [scenario, setScenario] = useState<string>('alle');
  const [line, setLine] = useState('');
  const [count, setCount] = useState({ done: 0, ok: 0 });
  const running = useRef(false);
  const listener = useRef<Listener | null>(null);
  const useMic = recognitionSupported() && app.micStatus !== 'nein';
  /** Fällt die Erkennung unterwegs aus, geht es ohne weiter (Pause statt Zuhören). */
  const micRef = useRef(useMic);

  useEffect(() => () => { running.current = false; listener.current?.abort(); stopSpeaking(); keepScreenOn(false); }, []);

  /** Übungsliste: fällige Sätze zuerst, dann gelernte, sonst die ersten neuen Sätze. */
  const pickItems = (): Sentence[] => {
    const all = [...content.sentences.values()].filter((s) => scenario === 'alle' || s.scenario === scenario);
    const due = new Set(dueCards([...app.cards.values()]).map((c) => c.id));
    const learned = all.filter((s) => { const c = app.cards.get(s.id); return c && isLearned(c); });
    const list = [...all.filter((s) => due.has(s.id)), ...shuffle(learned.filter((s) => !due.has(s.id)))];
    if (list.length < 5) list.push(...all.filter((s) => s.prio === 1 && !list.includes(s)).slice(0, 15));
    return list.slice(0, 30);
  };

  /** Hört zu, bis „listo“ gesagt wird oder lange Stille herrscht. */
  const listen = (silenceMs: number): Promise<{ text: string; cmd: ReturnType<typeof detectCommand>['command'] }> =>
    new Promise((resolve) => {
      let doneFlag = false;
      const end = (t: string) => {
        if (doneFlag) return;
        doneFlag = true;
        l.abort();
        const d = detectCommand(t);
        resolve({ text: d.rest, cmd: d.command });
      };
      const l = new Listener(speechLangFor(getState().settings.region), {
        onText: (t) => { setLine(t); const c = detectCommand(t).command; if (c) end(t); },
        onUnavailable: () => { micRef.current = false; setMicStatus('nein'); end(''); },
        silenceMs,
        onSilence: (t) => { if (t.trim()) end(t); },
        // iPhone: Erkennung pausiert nach Stille von selbst -> im Freihand-Modus gilt das als Ende der Antwort
        onPause: (t) => end(t),
        onDone: (t) => end(t),
      });
      listener.current = l;
      l.start();
      // Sicherheitsnetz: nach 60 s ohne alles weiter
      setTimeout(() => end(l.text), 60_000);
    });

  const run = async () => {
    running.current = true;
    micRef.current = useMic;
    setStatus('laeuft');
    await keepScreenOn(true);
    const items = pickItems();
    const pause = getState().settings.freihandPause * 1000;
    await sayDe(useMic ? `Los geht's. Sag „${pack().ui.doneWord}“, wenn du fertig bist.` : 'Los geht\'s. Antworte laut in der Pause.');
    // Pimsleur-Prinzip: Neue oder falsche Sätze kommen nach 3 anderen Sätzen noch einmal (je Satz einmal)
    const requeued = new Set<string>();
    const again = (idx: number, sent: Sentence) => {
      if (requeued.has(sent.id)) return;
      requeued.add(sent.id);
      items.splice(Math.min(items.length, idx + 4), 0, sent);
    };
    for (let i = 0; i < items.length && running.current; i++) {
      const s = items[i];
      const wasNew = !getState().cards.has(s.id);
      let repeat = true;
      while (repeat && running.current) {
        repeat = false;
        if (s.who === 'lokal') {
          // Verstehen: Spanisch hören, Bedeutung selbst überlegen, dann Auflösung
          setLine('Hör zu …');
          await sayEs(s.text);
          await wait(pause);
          if (!running.current) break;
          await sayDe(s.de);
          await sayEs(s.text, true);
          await recordPractice({ sid: s.id, kind: 'freihand', verdict: 'richtig', hintLevel: 0, graded: false });
          setCount((c) => ({ ...c, done: c.done + 1 }));
          if (wasNew) again(i, s);
          continue;
        }
        setLine(s.de);
        await sayDe(s.de);
        if (!running.current) break;
        if (micRef.current) {
          const { text, cmd } = await listen(Math.max(pause, 4000));
          if (!running.current) break;
          if (!micRef.current) { repeat = true; continue; }
          if (cmd === 'para') { setStatus('pause'); running.current = false; break; }
          if (cmd === 'repite') { repeat = true; continue; }
          const r = cmd === 'nose' || !text.trim() ? null : compareAnswer(text, [s.text, ...s.alt], content.vocab);
          const ok = r?.verdict === 'richtig' || r?.verdict === 'unklar';
          if (ok) {
            await sayDe('Richtig.');
            await sayEs(s.text);
          } else {
            await sayDe(r ? 'Fast. Richtig ist:' : 'Die Lösung:');
            await sayEs(s.text);
            await wait(500);
            await sayEs(s.text, true);
          }
          await recordPractice({
            sid: s.id, kind: 'freihand', verdict: ok ? 'richtig' : r ? r.verdict : 'falsch', hintLevel: 0,
            diffs: r && !ok ? r.diffs : undefined, said: text, expected: s.text, grade: r ? undefined : gradeFromResult('falsch', 0),
          });
          setCount((c) => ({ done: c.done + 1, ok: c.ok + (ok ? 1 : 0) }));
          if (!ok || wasNew) again(i, s);
        } else {
          // Ohne Spracherkennung: Pause zum Antworten, dann Lösung zweimal
          await wait(pause + s.text.length * 40);
          if (!running.current) break;
          await sayEs(s.text);
          await wait(400);
          await sayEs(s.text, true);
          await recordPractice({ sid: s.id, kind: 'freihand', verdict: 'richtig', hintLevel: 0, graded: false });
          setCount((c) => ({ ...c, done: c.done + 1 }));
          if (wasNew) again(i, s);
        }
        await wait(700);
      }
    }
    if (running.current) { await sayDe('Fertig. Gut gemacht!'); setStatus('ende'); }
    running.current = false;
    keepScreenOn(false);
  };

  const stop = () => {
    running.current = false;
    listener.current?.abort();
    stopSpeaking();
    keepScreenOn(false);
    setStatus('pause');
  };

  if (status === 'laeuft') {
    return (
      <div className="freihand-dark" onClick={stop}>
        <div className="fh-line">{line}</div>
        <div className="fh-count">{count.done} geübt</div>
        <div className="fh-hint">Irgendwo tippen = Pause{useMic ? ` · „${pack().ui.doneWord}“ = fertig · „${pack().ui.repeatWord}“ = nochmal · „${pack().ui.dunnoWord}“ = Lösung · „${pack().ui.stopWord}“ = Pause` : ''}</div>
      </div>
    );
  }

  return (
    <div className="page">
      <Header title="Freihand-Modus" back="#/ueben" />
      <Card>
        <p>Die App sagt dir einen Satz auf Deutsch, du antwortest laut auf {pack().ui.name}, dann hörst du die Lösung. Antworten von Einheimischen hörst du auf {pack().ui.name} und überlegst, was sie bedeuten.</p>
        <p className="muted">{useMic
          ? `Spracherkennung ist aktiv. Sag „${pack().ui.doneWord}“, wenn du fertig bist. Denkpausen sind kein Problem.`
          : `Ohne Spracherkennung: Du hast nach jedem Satz eine Pause zum Antworten (${app.settings.freihandPause} Sekunden plus Satzlänge, einstellbar).`}</p>
        <p className="muted">Der Bildschirm bleibt an und wird dunkel. Handy einfach in die Tasche stecken. Kopfhörer empfohlen.</p>
        <label>Szenario
          <select value={scenario} onChange={(e) => setScenario(e.target.value)}>
            <option value="alle">Alle (fällige zuerst)</option>
            {content.scenarios.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.title}</option>)}
          </select>
        </label>
        {status !== 'bereit' && <p className="ok-text">{count.done} Sätze geübt{useMic ? `, ${count.ok} richtig` : ''}.</p>}
        <Btn big onClick={run}>{status === 'pause' ? 'Neu starten' : '▶ Starten'}</Btn>
      </Card>
    </div>
  );
}
