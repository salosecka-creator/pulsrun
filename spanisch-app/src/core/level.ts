/**
 * Selbsteinschätzung beim Start: Wer schon etwas kann, steigt bei einem passenden Thema ein.
 * Die leichteren Themen bleiben jederzeit offen, gesperrt wird nichts.
 */
import type { Level } from './types';

export type SelfLevel = 'neu' | 'grundlagen' | 'verstehen' | 'unterhalten';

export interface SelfLevelOption {
  id: SelfLevel;
  label: string;
  sub: string;
  /** Niveau des Einstiegsthemas */
  level: Level;
}

export const SELF_LEVELS: SelfLevelOption[] = [
  { id: 'neu', label: 'Ich fange neu an', sub: 'Noch keine oder kaum Kenntnisse', level: 'A1' },
  { id: 'grundlagen', label: 'Ich kann ein bisschen', sub: 'Ich verstehe etwas, spreche aber noch kaum', level: 'A1' },
  { id: 'verstehen', label: 'Ich verstehe schon viel', sub: 'Lesen klappt gut, Sprechen fällt mir schwer', level: 'A2' },
  { id: 'unterhalten', label: 'Ich kann mich unterhalten', sub: 'Ich will flüssiger und sicherer sprechen', level: 'B1' },
];

const RANK: Record<Level, number> = { A1: 0, A2: 1, B1: 2 };

/**
 * Einstiegsthema: das erste Thema auf dem gewählten Niveau. Hat die Sprache (noch) keine Themen
 * auf diesem Niveau, das erste Thema des höchsten vorhandenen Niveaus darunter.
 */
export function startScenario(scenarios: { id: string; level?: Level }[], level: Level): string | undefined {
  if (!scenarios.length) return undefined;
  const lv = (s: { level?: Level }) => RANK[s.level ?? 'A1'];
  const exact = scenarios.find((s) => lv(s) >= RANK[level]);
  if (exact) return exact.id;
  const top = Math.max(...scenarios.map(lv));
  return scenarios.find((s) => lv(s) === top)!.id;
}

/** Niveau aus der Selbsteinschätzung (ohne Angabe: A1) */
export function selfLevelOf(id: SelfLevel | undefined): Level {
  return SELF_LEVELS.find((o) => o.id === id)?.level ?? 'A1';
}
