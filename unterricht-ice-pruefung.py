# ICE-Prüfung für den Unterrichtstest (Zweig unterricht-ice). Wertet die Rohdaten out/ut-<rolle>.json aller Rollen aus.
#   python3 -I unterricht-ice-pruefung.py <Ordner> [-v]      Ende 0 = bestanden, 1 = ROT, 2 = nicht prüfbar
# Gedacht für Lauf K (Connect mit K1: die Erneuerung der TURN-Zugangsdaten lässt gesunde Verbindungen in Ruhe):
#  (a) RUHE: Zu den Erneuerungszeiten (Abrufe von /api/config) darf auf einer stehenden Verbindung kein Angebot mit neuem
#      ice-ufrag (= ICE-Neustart) kommen. Erlaubt ist ein Neustart nur, wenn die Verbindung in den 20 s davor "disconnected"
#      oder "failed" war oder eine Netzlücke läuft. Ohne Erneuerungen im Lauf ist nichts bewiesen: dann "nicht prüfbar".
#  (b) NETZLÜCKE (Eingaben luecke_host / luecke_gast): Jede Verbindung des betroffenen Runners muss von der App selbst neu
#      gestartet werden (Angebot mit neuem ice-ufrag), dabei frische Relais-Kandidaten sammeln, keinen Kandidatenfehler der Art
#      "Zugangsdaten abgelehnt" (401, 403, 431, 437, 438, 441) bekommen, nicht "failed" melden, nicht neu aufgebaut werden, und
#      der Ton muss in beiden Richtungen spätestens 20 s nach dem Ende der Lücke wieder laufen. Dazu: wer anbietet (Firefox als
#      antwortende oder anbietende Seite) und wie alt die Zugangsdaten waren, mit denen die Verbindung aufgebaut wurde.
#  (c) 486 (Zuteilungskontingent des Relais) je Rolle: beim Einlass des Firefox-Gasts, in den Netzlücken, in Ruhe. Nur gezählt.
# Es werden keine Adressen und keine Zugangsdaten gelesen oder ausgegeben (die Rohdaten enthalten keine).
import json, glob, sys, collections

args = [a for a in sys.argv[1:] if a != '-v']
VERB = '-v' in sys.argv[1:]
if not args:
    print('Aufruf: unterricht-ice-pruefung.py <Ordner> [-v]'); sys.exit(2)
D = args[0]
J = {}
for r in ('host', 'linux', 'windows', 'mac', 'android'):
    g = [x for x in glob.glob(f'{D}/**/ut-{r}.json', recursive=True) if '/all/' not in x[len(D):]]
    if g:
        try: J[r] = json.load(open(g[0]))
        except Exception: pass
if 'host' not in J or len(J) < 2:
    print('ICE-PRÜFUNG: Messdaten fehlen (da sind nur ' + ', '.join(sorted(J)) + ')'); sys.exit(2)
END = J['host']['sched']['end']
rel = lambda r, t: (t - J[r]['start']) / 1000
ICE = {r: [(rel(r, e[0]), e[1:]) for e in J[r].get('ice') or []] for r in J}
if not any(ICE.values()):
    print('ICE-PRÜFUNG: keine ICE-Aufzeichnung in den Rohdaten (alter Messhaken)'); sys.exit(2)
ROWS = {r: [(rel(r, t), {x['pc']: x for x in row}) for t, row in J[r].get('video') or []] for r in J}
BORN = {r: {e[2]: rel(r, e[0]) for e in J[r].get('ev') or [] if e[1] == 'pc'} for r in J}
GONE = {r: {e[2]: rel(r, e[0]) for e in J[r].get('ev') or [] if e[1] == 'spur' and e[3] == 'removeTrack'} for r in J}
# Gegenstelle je Verbindung über die ice-ufrag-Marken (beide Enden tragen dieselben zwei)
marks = {r: collections.defaultdict(lambda: {'L': set(), 'R': set()}) for r in J}
for r in J:
    for t, e in ICE[r]:
        if e[0] == 'uf': marks[r][e[1]][e[2]].add(e[5])
PEER = {r: {} for r in J}
for r in J:
    for p, m in marks[r].items():
        for o in J:
            if o == r: continue
            for q, n in marks[o].items():
                if m['L'] & n['R'] or m['R'] & n['L']: PEER[r][p] = (o, q)
def states(r, pc): return [(t, e[2], e[3]) for t, e in ICE[r] if e[0] == 'st' and e[1] == pc and e[2] in ('ice', 'conn')]
def conn_at(r, pc, t):
    c = None
    for tt, k, s in states(r, pc):
        if tt > t: break
        if k == 'conn': c = s
    return c
def down_before(r, pc, t, span=20):
    return any(t - span <= tt <= t and s in ('disconnected', 'failed') for tt, k, s in states(r, pc))
GAPS = []  # (rolle, von, bis)
for r in J:
    for g in J[r].get('luecken') or []:
        if g.get('von') is not None and g.get('bis') is not None: GAPS.append((r, g['von'], g['bis'], g.get('an'), g.get('aus')))
in_gap = lambda t: any(v - 1 <= t <= b + 30 for _, v, b, _, _ in GAPS)
W = (J.get('linux') or {}).get('warteraum') or {}
try: EIN = W['anklopfen2']['s'] + W['gewartetS'] if W.get('eingelassen') else None
except Exception: EIN = None
name = D.rstrip('/').split('/')[-1]
print(f'ICE-PRÜFUNG {name}: Stand {J["host"].get("build", "?")}, Rollen {", ".join(J)}, geplantes Ende {END} s' + (f', Netzlücken {[(r, round(v), round(b)) for r, v, b, _, _ in GAPS]}' if GAPS else ', keine Netzlücke'))
rot, unklar = [], []

# ---------- (a) RUHE
viol, erlaubt, fetches = [], 0, {}
for r in J:
    first = min(BORN[r].values(), default=None)
    cfg = [t for t, e in ICE[r] if e[0] == 'cfg' and len(e) > 1 and e[1] == 200 and first is not None and first + 10 < t <= END]
    fetches[r] = cfg
    for t, e in ICE[r]:
        if not (e[0] == 'uf' and e[3] == 'offer' and e[4] is True and e[2] == 'L'): continue   # jedes Angebot einmal, beim Anbietenden
        if t > END: continue
        pc = e[1]
        if in_gap(t) or down_before(r, pc, t): erlaubt += 1; continue
        if conn_at(r, pc, t - 0.02) != 'connected': erlaubt += 1; continue
        near = [round(t - c, 1) for o in J for c in fetches.get(o, []) if -1 <= t - c <= 10] or [round(t - c, 1) for o in J for c in [x for x, y in ICE[o] if y[0] == 'cfg'] if -1 <= t - c <= 10]
        viol.append((round(t, 1), r, pc, (PEER[r].get(pc) or ('?',))[0], min(near, key=abs) if near else None))
nf = {r: len(v) for r, v in fetches.items()}
if sum(nf.values()) < 3 * len(J) and not viol:
    unklar.append(f'RUHE: zu wenige Erneuerungen im Lauf ({nf}), nichts bewiesen')
    print(f'???  RUHE       Erneuerungen je Rolle {nf}: zu wenige, nichts bewiesen')
elif viol:
    rot.append(f'RUHE: {len(viol)} Neustart-Angebote auf stehenden Verbindungen')
    bei = sum(1 for v in viol if v[4] is not None)
    print(f'ROT  RUHE       {len(viol)} Angebote mit neuem ice-ufrag auf stehenden Verbindungen, davon {bei} binnen 10 s nach einem Abruf von /api/config; Erneuerungen je Rolle {nf}; erlaubte Neustarts (Verbindung war unterbrochen oder Netzlücke) {erlaubt}')
    print('       erste: ' + ', '.join(f'{t} s {r}→{o}' for t, r, pc, o, n in viol[:8]) + (' …' if len(viol) > 8 else ''))
else:
    print(f'OK   RUHE       kein Angebot mit neuem ice-ufrag auf einer stehenden Verbindung; Erneuerungen je Rolle {nf}; erlaubte Neustarts (Verbindung war unterbrochen oder Netzlücke) {erlaubt}')

# ---------- (b) NETZLÜCKE
BAD_CODES = {401, 403, 431, 437, 438, 441}
seiten = collections.Counter()
def flow(r, pc, a, b):
    """Zuwachs der empfangenen Audiopakete von r auf pc je Zeile in (a, b]"""
    last = None; out = []
    for t, row in ROWS[r]:
        v = row[pc].get('ai') if pc in row else None
        if a < t <= b: out.append((t, None if v is None or last is None else v - last))
        if v is not None: last = v
    return out
for r, von, bis, an, aus in GAPS:
    if an != 'ok' or aus != 'ok':
        unklar.append(f'NETZLÜCKE {r} {von:.0f} s: Sperre nicht gesetzt oder nicht gelöst ({an}/{aus})')
        print(f'???  NETZLÜCKE  {r} {von:.0f}–{bis:.0f} s: Sperre {an} / Lösen {aus}'); continue
    pcs = [p for p in BORN[r] if conn_at(r, p, von - 0.5) == 'connected' and p in PEER[r]]
    if not pcs:
        unklar.append(f'NETZLÜCKE {r} {von:.0f} s: keine verbundene Verbindung'); print(f'???  NETZLÜCKE  {r} {von:.0f}–{bis:.0f} s: keine verbundene Verbindung'); continue
    for pc in pcs:
        o, q = PEER[r][pc]
        w0, w1 = von, bis + 30
        offers = [(t, 'L') for t, e in ICE[r] if e[0] == 'uf' and e[1] == pc and e[3] == 'offer' and e[4] is True and e[2] == 'L' and w0 <= t <= w1] + \
                 [(t, 'R') for t, e in ICE[r] if e[0] == 'uf' and e[1] == pc and e[3] == 'offer' and e[4] is True and e[2] == 'R' and w0 <= t <= w1]
        offers.sort()
        cand = {x: sum(1 for t, e in ICE[y] if e[0] == 'cand' and e[1] == z and e[2] == 'relay' and w0 <= t <= w1) for x, y, z in (('hier', r, pc), ('dort', o, q))}
        cerr = collections.Counter(e[2] for y, z in ((r, pc), (o, q)) for t, e in ICE[y] if e[0] == 'cerr' and e[1] == z and w0 <= t <= w1)
        st = [(round(t - von, 1), k, s) for t, k, s in states(r, pc) if w0 <= t <= w1 + 30] + [(round(t - von, 1), o[0] + ':' + k, s) for t, k, s in states(o, q) if w0 <= t <= w1 + 30]
        failed = [x for x in st if x[2] == 'failed']
        rebuilt = any(w0 <= GONE[y].get(z, -1) <= w1 + 30 for y, z in ((r, pc), (o, q)))
        # Ton wieder da: erste Zeile nach dem Ende der Lücke mit Zuwachs, je Richtung
        back = {}
        for lab, y, z in ((f'{o}→{r}', r, pc), (f'{r}→{o}', o, q)):
            f = [t for t, d in flow(y, z, bis, bis + 60) if d is not None and d > 0]
            back[lab] = round(f[0] - bis, 1) if f else None
        # Alter der Zugangsdaten, mit denen die Verbindung aufgebaut wurde (letzter Abruf vor dem Aufbau)
        age = None
        c0 = [t for t, e in ICE[r] if e[0] == 'cfg' and len(e) > 1 and e[1] == 200 and t <= BORN[r][pc] + 1]
        if c0: age = round(von - c0[-1])
        who = None
        if offers:
            who = r if offers[0][1] == 'L' else o
            if 'linux' in (r, o): seiten['Firefox bietet an' if who == 'linux' else 'Firefox antwortet'] += 1
        probleme = []
        if not offers: probleme.append('kein Neustart-Angebot')
        if offers and not (cand['hier'] or cand['dort']): probleme.append('keine frischen Relais-Kandidaten')
        if any(c in BAD_CODES for c in cerr): probleme.append('Kandidatenfehler ' + ', '.join(str(c) for c in sorted(cerr) if c in BAD_CODES))
        if failed: probleme.append('failed nach ' + ', '.join(f'{x[0]} s' for x in failed[:3]))
        if rebuilt: probleme.append('Verbindung neu aufgebaut')
        late = [k for k, v in back.items() if v is None or v > 20]
        if late: probleme.append('Ton nicht binnen 20 s zurück: ' + ', '.join(f'{k} {back[k]}' for k in late))
        txt = (f'{r}↔{o} Lücke {von:.0f}–{bis:.0f} s: Neustart {"von " + who + " bei +" + str(round(offers[0][0] - von, 1)) + " s" if offers else "fehlt"} ({len(offers)} Angebote), '
               f'frische Relais-Kandidaten {r} {cand["hier"]} / {o} {cand["dort"]}, Kandidatenfehler {dict(cerr) or "keine"}, Ton zurück nach {back}, Zugangsdaten beim Beginn der Lücke {age} s alt')
        if probleme:
            rot.append(f'NETZLÜCKE {r}↔{o}: ' + '; '.join(probleme)); print('ROT  NETZLÜCKE  ' + txt + ' | ' + '; '.join(probleme))
        else:
            print('OK   NETZLÜCKE  ' + txt)
        if VERB: print('       Zustände (s nach Beginn): ' + ' '.join(f'+{a}:{k}={s}' for a, k, s in sorted(st)))
if GAPS and 'linux' in J:
    print(f'     Firefox-Rollen beim Neustart nach den Lücken: {dict(seiten) or "keine Firefox-Verbindung betroffen"}')

# ---------- (c) 486
print('     486 je Rolle (Einlass des Firefox-Gasts ±25 s / in Netzlücken / in Ruhe), dazu andere Kandidatenfehler gesamt:')
for r in J:
    e486 = [t for t, e in ICE[r] if e[0] == 'cerr' and e[2] == 486 and t <= END]
    a = sum(1 for t in e486 if EIN is not None and EIN - 2 <= t <= EIN + 25)
    g = sum(1 for t in e486 if in_gap(t) and not (EIN is not None and EIN - 2 <= t <= EIN + 25))
    other = collections.Counter(e[2] for t, e in ICE[r] if e[0] == 'cerr' and e[2] != 486)
    tot = collections.Counter()
    for k, n in ((J[r].get('hook') or {}).get('cerr') or {}).items(): tot[k.split('|')[1]] += n
    print(f'       {r}: {a} / {g} / {len(e486) - a - g}' + (f'; andere mit Zeit {dict(other)}' if other else '') + (f'; Zähler des Hakens {dict(tot)}' if tot else '') + (' (Safari meldet keine Kandidatenfehler)' if r == 'mac' else ''))

if rot:
    print('ICE-PRÜFUNG: ROT – ' + '; '.join(rot)); sys.exit(1)
if unklar:
    print('ICE-PRÜFUNG: nicht prüfbar – ' + '; '.join(unklar)); sys.exit(2)
print('ICE-PRÜFUNG: bestanden'); sys.exit(0)
