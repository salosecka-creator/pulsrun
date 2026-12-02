import { beforeEach, describe, expect, it } from 'vitest';
import { buildContent } from '../src/core/content';
import { setLanguage } from '../src/lang';
import { contentSuite, fullProfile } from './contentSuite';

contentSuite('pt');

describe('Portugiesisch: Besonderheiten', () => {
  beforeEach(() => setLanguage('pt'));

  it('Region steuert Wortschatz und Anrede', () => {
    const pt = buildContent('pt', null), br = buildContent('br', null);
    expect(pt.sentences.get('p-res-10')!.text).toContain('casa de banho');
    expect(br.sentences.get('p-res-10')!.text).toContain('banheiro');
    expect(pt.sentences.get('p-cam-24')!.text).toContain('autocarro');
    expect(br.sentences.get('p-cam-24')!.text).toContain('ônibus');
    expect(pt.sentences.get('p-sm-13')!.text).toContain('a aprender');
    expect(br.sentences.get('p-sm-13')!.text).toContain('aprendendo');
  });

  it('Profil-Sätze, Reiseziele und Geschlecht', () => {
    const p = fullProfile('f');
    p.answers.beruf = ['controller'];
    p.answers['ziel:pt'] = ['algarve'];
    p.answers['zuletzt:pt'] = ['madeira'];
    const c = buildContent('pt', p);
    expect(c.sentences.get('p-sm-01')!.text).toBe('Chamo-me Tom.');
    expect(c.sentences.get('p-sm-29')!.text).toBe('Para o ano vou conhecer o Algarve.');
    expect(c.sentences.get('p-sm-28')!.text).toBe('No ano passado estive na Madeira.');
    expect(c.sentences.get('p-sm-28')!.de).toBe('Letztes Jahr war ich auf Madeira.');
    expect(c.sentences.get('p-res-18')!.text).toContain('obrigada');
    expect(c.scenarios.find((s) => s.id === 'smalltalk')!.lessons[1].sentenceIds).toContain('p-pf-ctrl-1');
  });

  it('Lautschrift ist überall vorhanden', () => {
    for (const region of ['pt', 'br']) {
      const c = buildContent(region, fullProfile('m'));
      for (const s of c.sentences.values()) expect(s.aus, s.id).toBeTruthy();
    }
  });
});
