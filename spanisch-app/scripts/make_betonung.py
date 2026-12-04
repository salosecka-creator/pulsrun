"""
Erzeugt content/it/betonung.json: für jedes italienische Wort der Inhalte die betonte Silbe
(als Schreibung mit Akzent, z. B. farmacia -> farmacìa, camera -> càmera) und die Wörter mit
stimmhaftem z (zero, pranzo).

Grund: Italienisch zeigt die Betonung nur am Wortende (città). Die Aussprachehilfe der App
braucht sie aber für jedes Wort. Quelle ist die Aussprache-Datenbank von espeak-ng.

Ablauf (nach jeder Änderung an den italienischen Texten):
  sudo apt-get install espeak-ng
  python3 scripts/make_betonung.py
Der Inhaltstest meldet Wörter, die im Verzeichnis fehlen.
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content', 'it')
OUT = os.path.join(CONTENT, 'betonung.json')

VOWELS = 'aeiouàèéìíòóùú'
ACCENT = {'a': 'à', 'e': 'è', 'i': 'ì', 'o': 'ò', 'u': 'ù'}
PLAIN = str.maketrans('àèéìíòóùú', 'aeeiioouu')
PUNCT = re.compile(r'[¿?¡!.,;:"“”„«»()…]')


def texts():
    """Alle italienischen Texte der Inhalte (Sätze, Alternativen, Beispielsätze, Orte)."""
    out = []
    def sentence(s):
        out.append(s.get('it', ''))
        out.extend(s.get('alt', []))
    for name in os.listdir(os.path.join(CONTENT, 'szenarien')):
        sc = json.load(open(os.path.join(CONTENT, 'szenarien', name), encoding='utf-8'))
        for s in sc['sentences']:
            sentence(s)
        for l in sc['lessons']:
            out.append(l['tip']['example'])
    perfil = json.load(open(os.path.join(CONTENT, 'perfil.json'), encoding='utf-8'))
    for q in perfil['questions']:
        for o in q.get('options', []):
            out.append(o.get('it', ''))
            out.append(o.get('em', ''))
            for s in o.get('sentences', []):
                sentence(s)
    return out


def words():
    found = set()
    for t in texts():
        for variant in (re.sub(r'\[\[([^|\]]*)\|([^\]]*)\]\]', r'\1', t), re.sub(r'\[\[([^|\]]*)\|([^\]]*)\]\]', r'\2', t)):
            variant = re.sub(r'\{\w+\}', ' ', variant).replace('’', "'")
            for tok in variant.split():
                tok = PUNCT.sub('', tok).lower()
                for part in tok.split("'"):
                    if re.search(r'[a-zàèéìíòóùú]', part) and not re.search(r'\d', part):
                        found.add(part)
    return sorted(found)


def espeak(word):
    return subprocess.run(['espeak-ng', '-v', 'it', '-q', '-x', word], capture_output=True, text=True).stdout.strip()


def ph_class(c):
    return {'E': 'e', 'O': 'o', 'U': 'u', 'I': 'i'}.get(c, c)


def analyse(ph):
    """(Klasse des betonten Vokals, Anzahl Vokale danach, Vokale gesamt) aus der espeak-Lautschrift."""
    ph = ph.replace('@', '')
    vow = 'aeEioOuUI'
    marks = [i for i, c in enumerate(ph) if c == "'"]
    if not marks:
        return None
    start = marks[0]
    stressed = next((i for i in range(start, len(ph)) if ph[i] in vow), None)
    if stressed is None:
        return None
    count = lambda s: sum(1 for c in s if c in vow or c in 'jw')
    return ph_class(ph[stressed]), count(ph[stressed + 1:]), count(ph)


def counted(w, p):
    """Indizes der Buchstaben, die als Vokal hörbar sind (stummes i in ci/gi/sci/gli vor Vokal fällt weg)."""
    idx = []
    for k, c in enumerate(w):
        if c not in VOWELS:
            continue
        if c == 'i' and k != p and k + 1 < len(w) and w[k + 1] in VOWELS and k > 0 and (w[k - 1] in 'cg' or w[k - 2:k] == 'gl'):
            continue
        idx.append(k)
    return idx


def stressed_letter(w, ph):
    a = analyse(ph)
    if not a:
        return None, 'keine Betonung'
    cls, after, total = a
    plain = w.translate(PLAIN)
    cands = []
    for p, c in enumerate(plain):
        if c not in 'aeiou':
            continue
        letters = counted(plain, p)
        n_after = sum(1 for k in letters if k > p)
        if c == cls and n_after == after:
            cands.append((p, len(letters) == total))
    if not cands:
        return None, f'kein Treffer ({ph})'
    best = [p for p, ok in cands if ok] or [p for p, _ in cands]
    return best[-1], None if len(best) == 1 else f'mehrdeutig {best} ({ph})'


def main():
    result, dz, problems = {}, [], []
    for w in words():
        if any(c in 'àèéìíòóùú' for c in w):
            result[w] = w
            continue
        ph = espeak(w)
        p, problem = stressed_letter(w, ph)
        if problem:
            problems.append(f'{w}: {problem}')
        if p is None:
            result[w] = w
        else:
            result[w] = w[:p] + ACCENT[w[p]] + w[p + 1:]
        if 'z' in w and 'dz' in ph:
            dz.append(w)
    data = {
        'hinweis': 'Erzeugt von scripts/make_betonung.py (Quelle: espeak-ng). Betonte Silbe als Akzent.',
        'woerter': dict(sorted(result.items())),
        'dz': sorted(dz),
    }
    json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    open(OUT, 'a').write('\n')
    print(len(result), 'Wörter,', len(dz), 'mit stimmhaftem z')
    for p in problems:
        print('  prüfen:', p, file=sys.stderr)


if __name__ == '__main__':
    main()
