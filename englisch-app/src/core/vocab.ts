/**
 * Häufige Wortformen und Grundwortschatz.
 * Zweck: Wenn die Spracherkennung z. B. „go“ statt „goes“ liefert, ist „go“ ein echtes
 * englisches Wort -> echter Fehler (3. Person). Unbekannte Wörter lösen dagegen eine Rückfrage aus.
 */

const REGULAR = ['work', 'live', 'like', 'love', 'want', 'need', 'help', 'call', 'ask', 'answer', 'wait', 'walk', 'talk', 'play', 'stay',
  'start', 'finish', 'open', 'close', 'watch', 'listen', 'look', 'cook', 'clean', 'book', 'order', 'check', 'pick', 'turn', 'cross',
  'try', 'study', 'travel', 'visit', 'move', 'use', 'change', 'arrive', 'enjoy', 'prefer', 'plan', 'stop', 'hope', 'miss', 'remember',
  'call', 'text', 'join', 'learn', 'happen', 'cancel', 'reschedule', 'recommend', 'explain', 'repeat', 'return', 'exchange', 'order',
  'charge', 'print', 'rent', 'park', 'carry', 'worry', 'hurry', 'apologize', 'complain', 'fix', 'need', 'share', 'agree', 'decide',
  'feel', 'relax', 'train', 'dance', 'paint', 'climb', 'jog', 'hike', 'shop', 'pack', 'land', 'board', 'cough', 'sneeze', 'look'];

/** Regelmäßige Formen: Grundform, -s, -ed, -ing */
function regularForms(v: string): string[] {
  const s = /(s|sh|ch|x|o)$/.test(v) ? v + 'es' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : v + 's';
  const ed = /e$/.test(v) ? v + 'd' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ied' : /^(stop|plan|shop|jog)$/.test(v) ? v + v.slice(-1) + 'ed' : v + 'ed';
  const ing = /ie$/.test(v) ? v.slice(0, -2) + 'ying' : /[^e]e$/.test(v) ? v.slice(0, -1) + 'ing' : /^(stop|plan|shop|jog|run|swim|sit|get|put|cut|set|begin|win)$/.test(v) ? v + v.slice(-1) + 'ing' : v + 'ing';
  return [v, s, ed, ing];
}

/** Unregelmäßige Verben (Grundform, -s, Vergangenheit, Partizip, -ing) */
const IRREGULAR: string[] = [
  'be', 'am', 'is', 'are', 'was', 'were', 'been', 'being',
  'have', 'has', 'had', 'having', 'do', 'does', 'did', 'done', 'doing',
  'go', 'goes', 'went', 'gone', 'going', 'get', 'gets', 'got', 'gotten', 'getting',
  'make', 'makes', 'made', 'making', 'take', 'takes', 'took', 'taken', 'taking', 'come', 'comes', 'came', 'coming',
  'see', 'sees', 'saw', 'seen', 'seeing', 'know', 'knows', 'knew', 'known', 'think', 'thinks', 'thought',
  'say', 'says', 'said', 'tell', 'tells', 'told', 'give', 'gives', 'gave', 'given', 'find', 'finds', 'found',
  'leave', 'leaves', 'left', 'bring', 'brings', 'brought', 'buy', 'buys', 'bought', 'pay', 'pays', 'paid',
  'meet', 'meets', 'met', 'eat', 'eats', 'ate', 'eaten', 'drink', 'drinks', 'drank', 'drunk', 'sleep', 'sleeps', 'slept',
  'speak', 'speaks', 'spoke', 'spoken', 'write', 'writes', 'wrote', 'written', 'forget', 'forgets', 'forgot', 'forgotten',
  'lose', 'loses', 'lost', 'spend', 'spends', 'spent', 'send', 'sends', 'sent', 'sit', 'sits', 'sat', 'stand', 'stood',
  'understand', 'understands', 'understood', 'break', 'broke', 'broken', 'drive', 'drives', 'drove', 'driven',
  'fly', 'flies', 'flew', 'flown', 'run', 'runs', 'ran', 'running', 'swim', 'swam', 'wear', 'wore', 'worn', 'hear', 'hears', 'heard',
  'keep', 'kept', 'put', 'puts', 'cut', 'let', 'set', 'hurt', 'hurts', 'cost', 'costs', 'read', 'reads', 'feel', 'feels', 'felt',
  'mean', 'means', 'meant', 'sell', 'sold', 'show', 'shown', 'win', 'won', 'begin', 'began', 'begun', 'choose', 'chose',
  'can', 'cannot', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'not',
];

/** Kleine Funktionswörter und sehr häufige Wörter */
const COMMON: string[] = [
  'i', 'me', 'my', 'mine', 'you', 'your', 'yours', 'he', 'him', 'his', 'she', 'her', 'hers', 'it', 'its', 'we', 'us', 'our',
  'they', 'them', 'their', 'this', 'that', 'these', 'those', 'a', 'an', 'the', 'some', 'any', 'no', 'yes', 'not', 'and', 'or', 'but',
  'so', 'because', 'if', 'when', 'where', 'what', 'who', 'why', 'how', 'which', 'there', 'here', 'very', 'really', 'too', 'also',
  'in', 'on', 'at', 'to', 'for', 'from', 'of', 'with', 'by', 'about', 'up', 'down', 'out', 'off', 'over', 'into', 'near', 'next',
  'please', 'thanks', 'thank', 'sorry', 'hello', 'hi', 'bye', 'ok', 'well', 'good', 'great', 'nice', 'fine', 'bad', 'much', 'many',
  'more', 'less', 'little', 'lot', 'all', 'every', 'one', 'two', 'three', 'now', 'then', 'today', 'tomorrow', 'yesterday', 'tonight',
  'always', 'never', 'often', 'sometimes', 'again', 'still', 'already', 'yet', 'just', 'only', 'maybe', 'probably',
];

let cache: string[] | null = null;
export function conjugationVocab(): string[] {
  if (cache) return cache;
  const all: string[] = [...IRREGULAR, ...COMMON];
  for (const v of REGULAR) all.push(...regularForms(v));
  cache = all;
  return all;
}
