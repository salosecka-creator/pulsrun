"""
Erzeugt die natürlichen Sprachaufnahmen für Charla mit den Microsoft-Neuronenstimmen (edge-tts).

Ablauf:
  1. npm run audio:texts            -> scripts/texts.json (alle Texte, die die App vorliest)
  2. python3 scripts/make_audio.py  -> public/audio/<sprache>-<variante>/<schlüssel>.mp3 (+ -s.mp3 langsam)

Vorhandene Dateien werden übersprungen, neue Sätze kommen also einfach dazu.
Hinweis: edge-tts nutzt den Vorlesedienst des Edge-Browsers (inoffiziell). Fällt er weg,
bleiben alle erzeugten Dateien nutzbar; für neue Sätze liest dann die Handystimme vor.
"""
import asyncio, json, os, sys
import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXTS = os.path.join(ROOT, 'scripts', 'texts.json')
OUT = os.path.join(ROOT, 'public', 'audio')
PROXY = os.environ.get('HTTPS_PROXY') or None

# Stimme a = deine Sätze, Stimme b = Einheimische
VOICES = {
    'es-es': ('es-ES-ElviraNeural', 'es-ES-AlvaroNeural'),
    'es-mx': ('es-MX-DaliaNeural', 'es-MX-JorgeNeural'),
    'pt-pt': ('pt-PT-RaquelNeural', 'pt-PT-DuarteNeural'),
    'pt-br': ('pt-BR-FranciscaNeural', 'pt-BR-AntonioNeural'),
    'it-it': ('it-IT-ElsaNeural', 'it-IT-DiegoNeural'),
    # Deutsche Übersetzungen und Ansagen (Freihand, „Deutsch vorlesen“)
    'de-de': ('de-DE-KatjaNeural', 'de-DE-ConradNeural'),
}
RATE_NORMAL = '-5%'
RATE_SLOW = '-35%'


async def synth(text, voice, rate, path, sem):
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return True
    async with sem:
        for attempt in range(4):
            try:
                com = edge_tts.Communicate(text, voice, rate=rate, proxy=PROXY)
                await com.save(path + '.tmp')
                if os.path.getsize(path + '.tmp') > 500:
                    os.replace(path + '.tmp', path)
                    return True
            except Exception as e:  # Netzwerk- oder Dienstfehler: kurz warten, erneut versuchen
                print('  Fehler', voice, text[:40], e, file=sys.stderr)
            await asyncio.sleep(2 * (attempt + 1))
    return False


async def main():
    data = json.load(open(TEXTS, encoding='utf-8'))
    sem = asyncio.Semaphore(4)
    only = sys.argv[1:]
    for variant, items in data.items():
        if only and variant not in only:
            continue
        a, b = VOICES[variant]
        folder = os.path.join(OUT, variant)
        os.makedirs(folder, exist_ok=True)
        jobs, normal, slow = [], [], []
        for it in items:
            voice = b if it['role'] == 'b' else a
            jobs.append((it['key'], False, synth(it['text'], voice, RATE_NORMAL, os.path.join(folder, it['key'] + '.mp3'), sem)))
            if it['slow']:
                jobs.append((it['key'], True, synth(it['text'], voice, RATE_SLOW, os.path.join(folder, it['key'] + '-s.mp3'), sem)))
        results = await asyncio.gather(*(j[2] for j in jobs))
        for (key, is_slow, _), ok in zip(jobs, results):
            if ok:
                (slow if is_slow else normal).append(key)
        json.dump({'normal': sorted(set(normal)), 'slow': sorted(set(slow))}, open(os.path.join(folder, 'index.json'), 'w'))
        # Aufnahmen, die nicht mehr gebraucht werden (z. B. alte Satzstücke), löschen
        keep = {k + '.mp3' for k in normal} | {k + '-s.mp3' for k in slow} | {'index.json'}
        removed = 0
        for f in os.listdir(folder):
            if f not in keep:
                os.remove(os.path.join(folder, f)); removed += 1
        print(variant, 'normal', len(set(normal)), 'langsam', len(set(slow)), 'von', len(items), 'entfernt', removed)


asyncio.run(main())
