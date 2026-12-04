import { describe, expect, it } from 'vitest';
import { toLautschriftIt, wordToLautschriftIt as w } from '../src/lang/it/lautschrift';

describe('Italienische Lautschrift', () => {
  it('Betonung aus dem Verzeichnis, auch wenn sie nicht auf der vorletzten Silbe liegt', () => {
    expect(w('farmacia')).toBe('far-ma-TSCHI-a');
    expect(w('camera')).toBe('KA-me-ra');
    expect(w('prendere')).toBe('PREN-de-re');
    expect(w('caffè')).toBe('kaf-FE');
    expect(w('ventitré')).toBe('wen-ti-TRE');
  });
  it('c, g, sc, gl, gn, qu und z', () => {
    expect(w('grazie')).toBe('GRA-zje');
    expect(w('ciao')).toBe('TSCHA-o');
    expect(w('chiave')).toBe('KJA-we');
    expect(w('buongiorno')).toBe('bwon-DSCHOR-no');
    expect(w('lasciare')).toBe('la-SCHA-re');
    expect(w('figlio')).toBe('FIL-jo');
    expect(w('bagno')).toBe('BAN-jo');
    expect(w('acqua')).toBe('AK-kwa');
    expect(w('pizza')).toBe('PIT-za');
    expect(w('mezzo')).toBe('MED-dso');
  });
  it('Doppelkonsonanten werden getrennt', () => {
    expect(w('vorrei')).toBe('wor-REJ');
    expect(w('biglietto')).toBe('bil-JET-to');
    expect(w('cappuccino')).toBe('kap-put-TSCHI-no');
  });
  it('stummes h, Gleitlaute, s und ß', () => {
    expect(w('ho')).toBe('o');
    expect(w('aiutarla')).toBe('a-ju-TAR-la');
    expect(w('vuole')).toBe('WUO-le');
    expect(w('tabaccaio')).toBe('ta-bak-KA-jo');
    expect(w('sono')).toBe('ßO-no');
    expect(w('casa')).toBe('KA-sa');
    expect(w('posso')).toBe('POS-ßo');
  });
  it('Apostroph-Verbindungen und Lehnwörter', () => {
    expect(w("l'acqua")).toBe('LAK-kwa');
    expect(w("c'è")).toBe('tsche');
    expect(w("dov'è")).toBe('do-WE');
    expect(w('wi-fi')).toBe('WAI-fai');
    expect(toLautschriftIt('Il conto, per favore.')).toBe('il KON-to, per fa-WO-re.');
  });
});
