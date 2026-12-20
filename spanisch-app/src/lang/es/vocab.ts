/**
 * Häufige Verbformen und Grundwortschatz.
 * Zweck: Wenn die Spracherkennung z. B. „tiene“ statt „tienes“ liefert, ist „tiene“ ein echtes
 * spanisches Wort -> echter Fehler (Verbendung). Unbekannte Wörter lösen dagegen eine Rückfrage aus.
 */

const REGULAR = {
  ar: ['hablar', 'trabajar', 'pagar', 'viajar', 'llamar', 'quedar', 'levantar', 'esperar', 'buscar', 'tardar', 'girar', 'cruzar', 'tomar', 'llevar', 'necesitar', 'gustar', 'encantar', 'bailar', 'cocinar', 'escuchar', 'entrenar', 'controlar', 'mostrar', 'enseñar', 'acercar', 'dedicar', 'estudiar', 'comprar', 'reservar', 'alquilar', 'cenar', 'desayunar', 'llegar', 'mirar', 'preguntar', 'tocar', 'usar', 'visitar', 'pasar', 'dejar', 'cambiar', 'probar', 'recomendar', 'contar', 'costar', 'empezar', 'pensar', 'jugar'],
  er: ['aprender', 'comer', 'beber', 'leer', 'correr', 'entender', 'coger', 'vender', 'creer', 'deber', 'querer', 'poder', 'tener', 'hacer', 'poner', 'traer', 'ver', 'saber', 'conocer', 'volver', 'perder'],
  ir: ['vivir', 'abrir', 'escribir', 'subir', 'decidir', 'salir', 'seguir', 'repetir', 'pedir', 'decir', 'venir', 'dormir', 'preferir', 'sentir'],
};

/** Regelmäßige Formen: Präsens, einfache Vergangenheit (ich/du/er), Imperativ (Sie), Gerundium */
function regularForms(inf: string): string[] {
  const stem = inf.slice(0, -2);
  const t = inf.slice(-2);
  if (t === 'ar') return [inf, stem + 'o', stem + 'as', stem + 'a', stem + 'amos', stem + 'áis', stem + 'an', stem + 'é', stem + 'aste', stem + 'ó', stem + 'e', stem + 'en', stem + 'ando', stem + 'aba', stem + 'ado'];
  if (t === 'er') return [inf, stem + 'o', stem + 'es', stem + 'e', stem + 'emos', stem + 'éis', stem + 'en', stem + 'í', stem + 'iste', stem + 'ió', stem + 'a', stem + 'an', stem + 'iendo', stem + 'ía', stem + 'ido'];
  return [inf, stem + 'o', stem + 'es', stem + 'e', stem + 'imos', stem + 'ís', stem + 'en', stem + 'í', stem + 'iste', stem + 'ió', stem + 'a', stem + 'an', stem + 'iendo', stem + 'ía', stem + 'ido'];
}

/** Unregelmäßige Formen der wichtigsten Verben */
const IRREGULAR: string[] = [
  // ser
  'soy', 'eres', 'es', 'somos', 'sois', 'son', 'fui', 'fuiste', 'fue', 'era', 'eras', 'sea',
  // estar
  'estoy', 'estás', 'está', 'estamos', 'estáis', 'están', 'estuve', 'estuvo', 'estaba', 'esté',
  // tener
  'tengo', 'tienes', 'tiene', 'tenemos', 'tenéis', 'tienen', 'tuve', 'tuvo', 'tenía', 'tenga',
  // ir
  'voy', 'vas', 'va', 'vamos', 'vais', 'van', 'iba', 'vaya', 'vayan', 'ido', 'yendo',
  // querer, poder, hacer
  'quiero', 'quieres', 'quiere', 'queremos', 'quieren', 'quise', 'quería',
  'puedo', 'puedes', 'puede', 'podemos', 'podéis', 'pueden', 'pude', 'pudo', 'podía',
  'hago', 'haces', 'hace', 'hacemos', 'hacen', 'hice', 'hizo', 'haga',
  // haber
  'hay', 'he', 'has', 'ha', 'hemos', 'han', 'había', 'hubo',
  // weitere
  'pongo', 'pones', 'pone', 'ponen', 'puse', 'ponga',
  'doy', 'das', 'da', 'dan', 'di', 'dio', 'dé', 'den',
  'traigo', 'traes', 'trae', 'traen', 'traje', 'traiga',
  'veo', 'ves', 've', 'ven', 'vi', 'vio',
  'salgo', 'sales', 'sale', 'salen', 'salí', 'salga',
  'sigo', 'sigues', 'sigue', 'siguen', 'siga', 'sigan',
  'cojo', 'coges', 'coge', 'coja', 'cojan',
  'entiendo', 'entiendes', 'entiende', 'entienden', 'entendí',
  'recomiendo', 'recomiendas', 'recomienda', 'recomiendan',
  'repito', 'repites', 'repite', 'repítelo', 'repetirlo',
  'pido', 'pides', 'pide', 'piden',
  'digo', 'dices', 'dice', 'dicen', 'dije',
  'vengo', 'vienes', 'viene', 'vienen', 'vine',
  'sé', 'sabes', 'sabe', 'conozco',
  'muestro', 'muestra', 'cuento', 'cuesta', 'cuestan', 'pienso', 'juego', 'juegas', 'juega', 'pruebo', 'empiezo', 'vuelvo', 'duermo', 'prefiero', 'siento',
  'pica', 'pican', 'llamo', 'llamas', 'llama', 'quedo', 'quedas', 'queda',
  // B1: Imperfekt (ich/du/wir/sie), Subjuntivo und Würde-Form der Themen „Früher und heute“ und „Meinung“
  'iba', 'ibas', 'íbamos', 'iban', 'veía', 'veías', 'vivías', 'vivíamos', 'vivían', 'trabajabas', 'trabajaban', 'jugabas', 'jugábamos',
  'solía', 'solías', 'suelo', 'sueles', 'suele', 'tenías', 'teníamos', 'eras', 'éramos', 'estabas', 'estábamos',
  'creo', 'crees', 'cree', 'creen', 'parece', 'parecen', 'opino', 'opinas', 'opina', 'depende', 'dependen',
  'sea', 'seas', 'sean', 'tengas', 'tengan', 'haya', 'hagas', 'vayas', 'pienses', 'piense', 'sientas', 'sienta', 'estés', 'puedas',
  'haría', 'harías', 'hablaría', 'hablarías', 'iría', 'irías', 'gustaría', 'debería', 'deberías', 'podría', 'podrías', 'tendría', 'tendrías',
  'ayudaste', 'ayudado', 'cambiaste', 'cambiado', 'empecé', 'pierdo', 'pierdes', 'pierde',
];

/** Kleine Funktionswörter und sehr häufige Wörter */
const COMMON: string[] = [
  'yo', 'tú', 'tu', 'él', 'el', 'ella', 'usted', 'nosotros', 'vosotros', 'ustedes', 'ellos', 'ellas',
  'me', 'te', 'se', 'nos', 'os', 'le', 'les', 'lo', 'la', 'los', 'las', 'mi', 'mis', 'tus', 'su', 'sus', 'mí', 'ti',
  'un', 'una', 'unos', 'unas', 'al', 'del', 'de', 'a', 'en', 'con', 'sin', 'por', 'para', 'y', 'o', 'pero', 'que', 'qué',
  'muy', 'mucho', 'mucha', 'muchos', 'muchas', 'poco', 'más', 'menos', 'también', 'tampoco', 'no', 'sí', 'si', 'ya', 'aquí', 'allí', 'ahí',
  'bien', 'mal', 'bueno', 'buena', 'vale', 'pues', 'oye', 'mira', 'venga', 'claro', 'hola', 'adiós', 'gracias', 'favor',
  'cuánto', 'cuántos', 'cuánta', 'dónde', 'cómo', 'cuándo', 'quién', 'cuál', 'este', 'esta', 'esto', 'eso', 'ese', 'esa',
  'hoy', 'mañana', 'ayer', 'ahora', 'luego', 'después', 'antes', 'siempre', 'nunca', 'todo', 'toda', 'todos', 'nada', 'algo',
  'agua', 'café', 'cerveza', 'vino', 'mesa', 'cuenta', 'baño', 'calle', 'hotel', 'playa', 'taxi', 'tren', 'autobús',
  'calor', 'frío', 'hambre', 'sed', 'caliente', 'embarazada', 'constipado',
];

let cache: string[] | null = null;
export function conjugationVocab(): string[] {
  if (cache) return cache;
  const all: string[] = [...IRREGULAR, ...COMMON];
  for (const list of Object.values(REGULAR)) for (const v of list) all.push(...regularForms(v));
  cache = all;
  return all;
}
