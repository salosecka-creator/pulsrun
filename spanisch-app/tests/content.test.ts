import { beforeEach, describe, expect, it } from 'vitest';
import { buildContent } from '../src/core/content';
import { setLanguage } from '../src/lang';
import { contentSuite, fullProfile } from './contentSuite';

contentSuite('es');

describe('Spanisch: Besonderheiten', () => {
  beforeEach(() => setLanguage('es'));
  it('Region steuert Wortschatz und Anrede', () => {
    const es = buildContent('es', null), mx = buildContent('mx', null);
    expect(es.sentences.get('cam-06')!.text).toContain('coja');
    expect(mx.sentences.get('cam-06')!.text).toContain('tome');
    expect(es.sentences.get('res-11')!.text).toContain('os');
    expect(mx.sentences.get('res-11')!.text).toContain('les');
    expect(es.sentences.get('res-02')!.aus).toContain('ßa');
  });

  it('Profil-Sätze werden in Small Talk eingefügt', () => {
    const p = fullProfile('m');
    p.answers.beruf = ['controller'];
    p.answers.hobbys = ['gym', 'reisen', 'feiern'];
    const c = buildContent('es', p);
    const l2 = c.scenarios.find((s) => s.id === 'smalltalk')!.lessons[1];
    expect(l2.sentenceIds).toContain('pf-ctrl-1');
    expect(c.sentences.get('sm-01')!.text).toBe('Me llamo Tom.');
    expect(c.sentences.get('sm-29')!.de).toContain('nach Mexiko');
    expect(c.sentences.get('res-25')!.text).toContain('alérgico');
  });

  it('ohne Profilangabe fehlen persönliche Lückensätze, statt halb leer zu erscheinen', () => {
    const c = buildContent('es', { name: '', ciudad: '', edad: '', gender: 'm', answers: {}, extra: '' });
    expect(c.sentences.has('sm-01')).toBe(false);
    expect(c.sentences.has('sm-07')).toBe(false);
    expect(c.sentences.has('sm-02')).toBe(true);
  });
});
