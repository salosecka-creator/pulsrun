/**
 * Kurze Rückmeldetöne, erzeugt mit Web Audio (keine Dateien, keine Lizenzfragen).
 * richtig: zwei helle aufsteigende Töne · fast/falsch: zwei weiche tiefe Töne ·
 * geschafft: kleiner Dreiklang. Abschaltbar in den Einstellungen.
 */
import { audioCtx } from './clips';

export type SoundName = 'richtig' | 'weich' | 'geschafft' | 'tipp';

const NOTES: Record<SoundName, { f: number; t: number; d: number; type: OscillatorType; vol: number }[]> = {
  richtig: [
    { f: 880, t: 0, d: 0.16, type: 'triangle', vol: 0.22 },
    { f: 1318.5, t: 0.09, d: 0.28, type: 'triangle', vol: 0.22 },
  ],
  weich: [
    { f: 392, t: 0, d: 0.16, type: 'sine', vol: 0.2 },
    { f: 311.1, t: 0.12, d: 0.26, type: 'sine', vol: 0.2 },
  ],
  geschafft: [
    { f: 523.3, t: 0, d: 0.2, type: 'triangle', vol: 0.2 },
    { f: 659.3, t: 0.11, d: 0.2, type: 'triangle', vol: 0.2 },
    { f: 784, t: 0.22, d: 0.2, type: 'triangle', vol: 0.2 },
    { f: 1046.5, t: 0.33, d: 0.5, type: 'triangle', vol: 0.22 },
  ],
  tipp: [{ f: 660, t: 0, d: 0.06, type: 'sine', vol: 0.08 }],
};

let enabled = true;
export function setSoundsEnabled(on: boolean) { enabled = on; }

export function playSound(name: SoundName): void {
  if (!enabled) return;
  const c = audioCtx();
  if (!c) return;
  try {
    if (c.state !== 'running') c.resume().catch(() => {});
    const start = c.currentTime + 0.02;
    for (const n of NOTES[name]) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = n.type;
      osc.frequency.value = n.f;
      const t = start + n.t;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(n.vol, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + n.d);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + n.d + 0.05);
    }
  } catch { /* Ton ist nur Zugabe */ }
}
