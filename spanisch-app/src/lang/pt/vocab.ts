/**
 * Häufige portugiesische Verbformen und Grundwortschatz (Portugal und Brasilien).
 * Zweck wie im Spanischen: Ist ein gehörtes Wort ein echtes Wort, ist eine Abweichung
 * ein echter Fehler (z. B. „tem“ statt „tens“). Unbekannte Wörter lösen eine Rückfrage aus.
 */

const REGULAR = {
  ar: ['falar', 'trabalhar', 'pagar', 'viajar', 'chamar', 'ficar', 'levantar', 'esperar', 'procurar', 'demorar', 'virar', 'atravessar', 'tomar', 'levar', 'precisar', 'gostar', 'adorar', 'dançar', 'cozinhar', 'treinar', 'controlar', 'mostrar', 'morar', 'jantar', 'almoçar', 'chegar', 'olhar', 'perguntar', 'tocar', 'usar', 'visitar', 'passar', 'deixar', 'mudar', 'provar', 'recomendar', 'contar', 'custar', 'começar', 'pensar', 'jogar', 'acordar', 'estudar', 'comprar', 'reservar', 'alugar', 'aproximar', 'apanhar', 'pegar', 'andar', 'entrar', 'achar', 'tirar', 'estacionar', 'ensinar'],
  er: ['aprender', 'comer', 'beber', 'correr', 'entender', 'perceber', 'vender', 'dever', 'conhecer', 'escolher', 'viver', 'receber', 'responder', 'esquecer'],
  ir: ['abrir', 'partir', 'decidir', 'assistir', 'dividir', 'repetir', 'seguir', 'servir', 'preferir', 'sentir', 'dormir', 'subir', 'divertir'],
};

function regularForms(inf: string): string[] {
  const stem = inf.slice(0, -2);
  const t = inf.slice(-2);
  if (t === 'ar') return [inf, stem + 'o', stem + 'as', stem + 'a', stem + 'amos', stem + 'ais', stem + 'am', stem + 'ei', stem + 'aste', stem + 'ou', stem + 'aram', stem + 'e', stem + 'em', stem + 'ando', stem + 'ava', stem + 'ado', stem + 'ada'];
  if (t === 'er') return [inf, stem + 'o', stem + 'es', stem + 'e', stem + 'emos', stem + 'eis', stem + 'em', stem + 'i', stem + 'este', stem + 'eu', stem + 'eram', stem + 'a', stem + 'am', stem + 'endo', stem + 'ia', stem + 'ido'];
  return [inf, stem + 'o', stem + 'es', stem + 'e', stem + 'imos', stem + 'is', stem + 'em', stem + 'i', stem + 'iste', stem + 'iu', stem + 'iram', stem + 'a', stem + 'am', stem + 'indo', stem + 'ia', stem + 'ido'];
}

const IRREGULAR: string[] = [
  // ser
  'sou', 'és', 'é', 'somos', 'são', 'era', 'eras', 'éramos', 'eram', 'fui', 'foste', 'foi', 'fomos', 'foram', 'seja', 'sido',
  // estar
  'estou', 'estás', 'está', 'estamos', 'estão', 'estava', 'estive', 'esteve', 'esteja', 'tô', 'tá',
  // ter
  'tenho', 'tens', 'tem', 'temos', 'têm', 'tinha', 'tive', 'teve', 'tenha', 'tido',
  // ir
  'vou', 'vais', 'vai', 'vamos', 'vão', 'ia', 'iam', 'vá', 'vá', 'indo', 'ido',
  // fazer, poder, querer, haver
  'faço', 'fazes', 'faz', 'fazemos', 'fazem', 'fiz', 'fez', 'faça', 'feito',
  'posso', 'podes', 'pode', 'podemos', 'podem', 'pude', 'pôde', 'podia',
  'quero', 'queres', 'quer', 'queremos', 'querem', 'quis', 'queria',
  'há', 'havia', 'houve',
  // weitere
  'vejo', 'vês', 'vê', 'veem', 'vi', 'viu', 'visto',
  'dou', 'dás', 'dá', 'dão', 'dei', 'deu', 'dê',
  'trago', 'trazes', 'traz', 'trazem', 'trouxe', 'traga',
  'venho', 'vens', 'vem', 'vêm', 'vim', 'veio', 'venha',
  'saio', 'sais', 'sai', 'saem', 'saí', 'saiu', 'saia',
  'sigo', 'segues', 'segue', 'seguem', 'siga', 'sigam',
  'digo', 'dizes', 'diz', 'dizem', 'disse', 'diga',
  'peço', 'pedes', 'pede', 'pedem', 'pedi', 'peça',
  'sei', 'sabes', 'sabe', 'sabem', 'soube', 'saiba',
  'ponho', 'pões', 'põe', 'põem', 'pus', 'pôs', 'ponha',
  'ouço', 'ouves', 'ouve', 'ouvem', 'ouvi', 'ouvir',
  'leio', 'lês', 'lê', 'leem', 'li', 'ler',
  'durmo', 'prefiro', 'sinto', 'repito', 'sirvo', 'sirva', 'vire', 'atravesse',
  'chamo', 'chamas', 'chama', 'chamo-me', 'chamas-te', 'levanto-me', 'me', 'pode-me', 'mostrar-me',
];

const COMMON: string[] = [
  'eu', 'tu', 'você', 'vocês', 'ele', 'ela', 'nós', 'vós', 'eles', 'elas', 'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas',
  'me', 'te', 'se', 'nos', 'vos', 'lhe', 'lhes', 'mim', 'ti', 'comigo', 'contigo',
  'meu', 'minha', 'meus', 'minhas', 'teu', 'tua', 'seu', 'sua', 'nosso', 'nossa',
  'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'num', 'numa', 'a', 'ao', 'à', 'aos', 'às',
  'para', 'pra', 'por', 'pelo', 'pela', 'com', 'sem', 'e', 'ou', 'mas', 'que', 'se', 'porque',
  'muito', 'muita', 'muitos', 'muitas', 'pouco', 'mais', 'menos', 'também', 'não', 'sim', 'já', 'aqui', 'ali', 'lá', 'aí',
  'bem', 'mal', 'bom', 'boa', 'olá', 'oi', 'tchau', 'adeus', 'obrigado', 'obrigada', 'favor', 'desculpe', 'desculpa',
  'quanto', 'quantos', 'quanta', 'onde', 'como', 'quando', 'quem', 'qual', 'este', 'esta', 'isto', 'isso', 'esse', 'essa', 'aquele',
  'hoje', 'amanhã', 'ontem', 'agora', 'depois', 'antes', 'sempre', 'nunca', 'tudo', 'nada', 'algo', 'alguma', 'coisa',
  'água', 'café', 'cerveja', 'vinho', 'mesa', 'conta', 'rua', 'hotel', 'praia', 'táxi', 'comboio', 'trem', 'autocarro', 'ônibus',
  'calor', 'frio', 'fome', 'sede', 'pronto', 'pronta', 'então', 'pois', 'tá', 'né', 'olha', 'ok', 'okay', 'tipo', 'claro',
];

let cache: string[] | null = null;
export function conjugationVocabPt(): string[] {
  if (cache) return cache;
  const all: string[] = [...IRREGULAR, ...COMMON];
  for (const list of Object.values(REGULAR)) for (const v of list) all.push(...regularForms(v));
  cache = all;
  return all;
}
