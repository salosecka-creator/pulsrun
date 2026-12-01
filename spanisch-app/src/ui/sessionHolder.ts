/** Hält die aktuell laufende Einheit und die zuletzt geübten Sätze (für den Claude-Auftrag). */
import type { Session } from '../core/session';

let current: Session | null = null;
let recent: string[] = [];
let recentScenario = '';

export function setSession(s: Session) { current = s; }
export function getSession(): Session | null { return current; }
export function setRecent(ids: string[], scenario: string) { recent = ids; recentScenario = scenario; }
export function getRecent(): { ids: string[]; scenario: string } { return { ids: recent, scenario: recentScenario }; }
