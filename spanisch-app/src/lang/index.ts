/**
 * Verzeichnis der Sprachpakete und die aktuell gewählte Sprache.
 * Die Kernlogik fragt das aktive Paket über pack() ab.
 */
import type { LangId, LanguagePack } from './types';
import { es } from './es';
import { pt } from './pt';

export const PACKS: Record<LangId, LanguagePack> = { es, pt };
export const LANG_ORDER: LangId[] = ['es', 'pt'];

let active: LanguagePack = es;

export function pack(): LanguagePack {
  return active;
}

export function setLanguage(id: LangId): void {
  active = PACKS[id] ?? es;
}

export type { LangId, LanguagePack };
