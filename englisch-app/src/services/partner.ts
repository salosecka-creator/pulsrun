/**
 * Vorbereitung für einen späteren KI-Gesprächspartner direkt in der App.
 *
 * Heute gibt es nur die „Gesprächsbrücke“ zur Claude-App (Auftrag kopieren, Ergebnis einfügen).
 * Später kann hier z. B. Google Gemini im Gratis-Tarif angeschlossen werden:
 * Eine neue Klasse implementiert ConversationPartner, der Rest der App (Fehler-Tracker,
 * Merksätze, Wiederholung) bleibt unverändert, weil das Ergebnis im selben Format
 * (ParsedResult aus core/claudeBridge) zurückkommt.
 */
import type { ParsedResult } from '../core/claudeBridge';

export interface ConversationTurn { role: 'lehrer' | 'ich'; text: string }

export interface ConversationPartner {
  id: string;
  name: string;
  /** true, wenn der Partner direkt in der App antworten kann (z. B. mit API-Schlüssel) */
  inApp: boolean;
  /** Nächste Antwort des Lehrers (nur bei inApp) */
  reply?(systemPrompt: string, history: ConversationTurn[]): Promise<string>;
  /** Abschluss: Merksätze und Fehler im gemeinsamen Format */
  finish?(systemPrompt: string, history: ConversationTurn[]): Promise<ParsedResult>;
}

/** Die heutige Lösung: externes Gespräch in der Claude-App. */
export const claudeAppBridge: ConversationPartner = {
  id: 'claude-app',
  name: 'Claude-App (Sprachmodus)',
  inApp: false,
};

export const PARTNERS: ConversationPartner[] = [claudeAppBridge];
