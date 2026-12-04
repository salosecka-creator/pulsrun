/**
 * Häufige italienische Verbformen und Grundwortschatz.
 * Zweck wie im Spanischen: Ist ein gehörtes Wort ein echtes Wort, ist eine Abweichung
 * ein echter Fehler (z. B. „ha“ statt „hai“). Unbekannte Wörter lösen eine Rückfrage aus.
 */

const REGULAR = {
  are: ['parlare', 'lavorare', 'pagare', 'viaggiare', 'chiamare', 'restare', 'aspettare', 'cercare', 'girare', 'attraversare', 'portare', 'amare', 'ballare', 'cucinare', 'ascoltare', 'allenare', 'controllare', 'abitare', 'cenare', 'pranzare', 'arrivare', 'guardare', 'domandare', 'suonare', 'usare', 'visitare', 'passare', 'lasciare', 'cambiare', 'provare', 'consigliare', 'raccontare', 'costare', 'pensare', 'giocare', 'studiare', 'comprare', 'prenotare', 'noleggiare', 'entrare', 'trovare', 'parcheggiare', 'insegnare', 'mangiare', 'cominciare', 'tornare', 'scusare', 'accettare', 'mandare', 'fermare', 'funzionare', 'lavare', 'continuare', 'ordinare', 'assaggiare', 'incontrare', 'sbagliare'],
  ere: ['prendere', 'vendere', 'vivere', 'chiedere', 'credere', 'chiudere', 'ripetere', 'scendere', 'spendere', 'perdere', 'leggere', 'scrivere', 'vedere', 'mettere', 'correre', 'ricevere', 'decidere', 'rispondere', 'scegliere', 'conoscere'],
  ire: ['dormire', 'partire', 'sentire', 'aprire', 'offrire', 'seguire', 'servire', 'pulire', 'preferire', 'capire', 'finire', 'spedire', 'suggerire'],
};

/** Präsens, Passato prossimo (Partizip), Imperfekt (ich/er), Imperativ (Lei), Gerundium */
function regularForms(inf: string): string[] {
  const stem = inf.slice(0, -3);
  const t = inf.slice(-3);
  if (t === 'are') {
    // mangi-are: kein doppeltes i (mangi, mangiamo); cerc-are/pag-are: h vor i und e (cerchi, paghiamo)
    const soft = stem.endsWith('i') ? stem.slice(0, -1) : /[cg]$/.test(stem) ? stem + 'h' : stem;
    return [inf, stem + 'o', soft + 'i', stem + 'a', soft + 'iamo', stem + 'ate', stem + 'ano', stem + 'ato', stem + 'ata', stem + 'avo', stem + 'ava', stem + 'ando', soft + 'erò', soft + 'erei', soft + 'i'];
  }
  if (t === 'ere') return [inf, stem + 'o', stem + 'i', stem + 'e', stem + 'iamo', stem + 'ete', stem + 'ono', stem + 'uto', stem + 'evo', stem + 'eva', stem + 'a', stem + 'endo', stem + 'erò', stem + 'erei'];
  // -ire: auch die Form mit -isc- (capisco, preferisce)
  return [inf, stem + 'o', stem + 'i', stem + 'e', stem + 'iamo', stem + 'ite', stem + 'ono', stem + 'ito', stem + 'ivo', stem + 'iva', stem + 'a', stem + 'endo', stem + 'irò', stem + 'irei',
    stem + 'isco', stem + 'isci', stem + 'isce', stem + 'iscono', stem + 'isca'];
}

const IRREGULAR: string[] = [
  // essere
  'sono', 'sei', 'è', 'siamo', 'siete', 'ero', 'eri', 'era', 'erano', 'stato', 'stata', 'stati', 'sarò', 'sarà', 'sia', 'fossi',
  // stare
  'sto', 'stai', 'sta', 'stiamo', 'state', 'stanno', 'stavo', 'stava', 'stia',
  // avere
  'ho', 'hai', 'ha', 'abbiamo', 'avete', 'hanno', 'avevo', 'aveva', 'avuto', 'abbia', 'avrò',
  // andare, fare, potere, volere, dovere
  'vado', 'vai', 'va', 'andiamo', 'andate', 'vanno', 'andato', 'andata', 'andavo', 'vada', 'andrò',
  'faccio', 'fai', 'fa', 'facciamo', 'fate', 'fanno', 'fatto', 'facevo', 'faccia', 'farò',
  'posso', 'puoi', 'può', 'possiamo', 'potete', 'possono', 'potuto', 'potrei', 'potrebbe',
  'voglio', 'vuoi', 'vuole', 'vogliamo', 'volete', 'vogliono', 'voluto', 'vorrei', 'vorremmo', 'volevo',
  'devo', 'devi', 'deve', 'dobbiamo', 'dovete', 'devono', 'dovuto', 'dovrei',
  // weitere
  'do', 'dai', 'dà', 'danno', 'dato', 'dia', 'dica', 'dice', 'dico', 'dici', 'dite', 'detto', 'dimmi', 'mi dica',
  'vengo', 'vieni', 'viene', 'veniamo', 'vengono', 'venuto', 'venuta', 'venga',
  'esco', 'esci', 'esce', 'usciamo', 'escono', 'uscito', 'uscita', 'esca',
  'so', 'sai', 'sa', 'sappiamo', 'sanno', 'saputo',
  'bevo', 'bevi', 'beve', 'beviamo', 'bevono', 'bevuto', 'bere',
  'tengo', 'tieni', 'tiene', 'tengono', 'tenga', 'tenere',
  'rimango', 'rimani', 'rimane', 'rimasto', 'rimasta', 'rimanere',
  'scelgo', 'scegli', 'sceglie', 'scelto',
  'preso', 'presa', 'messo', 'visto', 'vista', 'letto', 'scritto', 'chiesto', 'chiuso', 'aperto', 'offerto', 'speso', 'perso', 'sceso', 'deciso',
  'piace', 'piacciono', 'piaceva', 'piaciuto', 'piaciuta', 'piacerebbe',
  'c’è', "c'è", 'ci sono', 'mi chiamo', 'ti chiami', 'si chiama',
];

const COMMON: string[] = [
  'io', 'tu', 'lui', 'lei', 'noi', 'voi', 'loro', 'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', "un'", "l'",
  'mi', 'ti', 'si', 'ci', 'vi', 'me', 'te', 'ne', 'mio', 'mia', 'miei', 'mie', 'tuo', 'tua', 'suo', 'sua', 'nostro', 'nostra',
  'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'del', 'della', 'dello', 'dei', 'delle', 'al', 'alla', 'ai', 'alle',
  'nel', 'nella', 'nei', 'nelle', 'dal', 'dalla', 'sul', 'sulla', 'e', 'o', 'ma', 'che', 'se', 'perché', 'quando', 'come', 'dove',
  'molto', 'molta', 'molti', 'molte', 'poco', 'più', 'meno', 'anche', 'non', 'no', 'sì', 'già', 'qui', 'qua', 'lì', 'là',
  'bene', 'male', 'buono', 'buona', 'ciao', 'salve', 'grazie', 'prego', 'scusi', 'scusa', 'per favore', 'favore',
  'quanto', 'quanta', 'quanti', 'quale', 'chi', 'cosa', 'questo', 'questa', 'quello', 'quella', 'tutto', 'niente', 'qualcosa',
  'oggi', 'domani', 'ieri', 'adesso', 'ora', 'dopo', 'prima', 'sempre', 'mai', 'allora', 'ecco', 'beh', 'dunque', 'magari',
  'acqua', 'caffè', 'birra', 'vino', 'tavolo', 'conto', 'strada', 'via', 'albergo', 'spiaggia', 'treno', 'autobus', 'taxi',
  'caldo', 'freddo', 'fame', 'sete', 'ok', 'okay', 'certo', 'va', 'd’accordo', "d'accordo", 'sì', 'esatto', 'perfetto',
];

let cache: string[] | null = null;
export function conjugationVocabIt(): string[] {
  if (cache) return cache;
  const all: string[] = [];
  for (const w of [...IRREGULAR, ...COMMON]) all.push(...w.replace(/['’]/g, ' ').split(/\s+/).filter(Boolean));
  for (const list of Object.values(REGULAR)) for (const v of list) all.push(...regularForms(v));
  cache = all;
  return all;
}
