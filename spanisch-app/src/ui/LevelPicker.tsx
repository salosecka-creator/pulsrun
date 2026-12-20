/**
 * Auswahl „Wie gut kannst du schon …?“ (Start und Einstellungen).
 * Setzt das Einstiegsthema der aktiven Sprache; alle Themen bleiben frei wählbar.
 */
import { SELF_LEVELS, startScenario, type SelfLevel } from '../core/level';
import { pack } from '../lang';
import { saveSettings, setLastScenario, useApp, useContent } from './store';

export function LevelPicker() {
  const app = useApp();
  const content = useContent();
  const L = pack();
  const chosen = app.settings.selfLevel?.[L.id];
  const pick = async (id: SelfLevel) => {
    const opt = SELF_LEVELS.find((o) => o.id === id)!;
    await saveSettings({ selfLevel: { ...app.settings.selfLevel, [L.id]: id } });
    const start = startScenario(content.scenarios, opt.level);
    if (start) await setLastScenario(start);
  };
  const opt = SELF_LEVELS.find((o) => o.id === chosen);
  const start = opt ? content.scenarios.find((s) => s.id === startScenario(content.scenarios, opt.level)) : undefined;
  const reached = start && opt && start.level === opt.level;
  return (
    <div className="level-picker">
      <div className="choices stack">
        {SELF_LEVELS.map((o) => (
          <button key={o.id} className={`chip big lp-opt ${chosen === o.id ? 'on' : ''}`} onClick={() => pick(o.id)}>
            <b>{o.label}</b><small>{o.sub}</small>
          </button>
        ))}
      </div>
      {start && opt && (
        <p className="lp-start">
          Du startest bei <b>{start.icon} {start.title}</b> ({start.level}).
          {!reached && ` Für ${L.ui.name} gibt es noch keine Themen auf ${opt.level}, das ist das anspruchsvollste.`}
          {' '}Leichtere Themen kannst du jederzeit oben auf der Startseite antippen.
        </p>
      )}
    </div>
  );
}
