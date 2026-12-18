# ICE-Prüfung für den Unterrichtstest (Zweig unterricht-ice). Wertet die Rohdaten out/ut-<rolle>.json aller Rollen aus.
#   python3 -I unterricht-ice-pruefung.py <Ordner> [-v]      Ende 0 = bestanden, 1 = ROT, 2 = nicht prüfbar
# Gedacht für die Läufe K (Connect mit K1: die Erneuerung der TURN-Zugangsdaten lässt gesunde Verbindungen in Ruhe):
#  (a) RUHE: Auf einer stehenden Verbindung darf kein Angebot mit neuem ice-ufrag (= ICE-Neustart) kommen. Erlaubt ist ein
#      Neustart nur, wenn die Verbindung in den 20 s davor "disconnected" oder "failed" war oder eine Netzlücke läuft.
#      Ohne Erneuerungen im Lauf ist nichts bewiesen: dann "nicht prüfbar".
#  (b) ABRUFE und BÜNDEL: je Rolle höchstens ein Abruf von /api/config je Periode (kein zweiter binnen 5 s), und nie zwei
#      Angebote mit neuem ice-ufrag binnen 2 s auf derselben Verbindung.
#  (c) SETCONFIGURATION (Messhaken ab 19.12.2026): Jedem setConfiguration einer antwortenden Seite (direkt nach einem fremden
#      Angebot mit neuem ice-ufrag) muss eine Antwort mit neuem ice-ufrag folgen, und das nächste eigene Angebot dieser Seite muss
#      denselben ice-ufrag tragen (kein versteckter Neustart; auch Safari). setConfiguration ohne folgenden Neustart ist ROT.
#  (d) NETZLÜCKE (Eingaben luecke_host / luecke_gast): Jedes Paar des betroffenen Runners muss von der App selbst neu gestartet
#      werden (Angebot mit neuem ice-ufrag), dabei frische Relais-Kandidaten sammeln, keinen Kandidatenfehler der Art
#      "Zugangsdaten abgelehnt" (401, 403, 431, 437, 438, 441) bekommen, nicht "failed" melden, nicht neu aufgebaut werden, und
#      der Ton muss in beiden Richtungen spätestens 20 s nach dem Ende der Lücke wieder laufen. Dazu: wer anbietet (Firefox als
#      antwortende oder anbietende Seite), wie viele Neustarts es waren und wie alt die Zugangsdaten waren, mit denen die
#      Verbindung aufgebaut wurde (über 600 s = abgelaufen).
#  (e) 486 (Zuteilungskontingent des Relais) je Rolle: beim Einlass des Firefox-Gasts, in den Netzlücken, in Ruhe. Nur gezählt.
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
def alive(r, pc, t): return BORN[r].get(pc, 9e9) <= t and not (pc in GONE[r] and GONE[r][pc] <= t)
def conn_at(r, pc, t):
    c = None
    for tt, k, s in states(r, pc):
        if tt > t: break
        if k == 'conn': c = s
    return c if alive(r, pc, t) else 'closed'
def down_before(r, pc, t, span=20):
    return any(t - span <= tt <= t and s in ('disconnected', 'failed') for tt, k, s in states(r, pc))
GAPS = []  # (rolle, von, bis, an, aus, art)
for r in J:
    for g in J[r].get('luecken') or []:
        if g.get('von') is not None and g.get('bis') is not None: GAPS.append((r, g['von'], g['bis'], g.get('an'), g.get('aus'), g.get('art', 'beide')))
in_gap = lambda t: any(g[1] - 1 <= t <= g[2] + 30 for g in GAPS)
W = (J.get('linux') or {}).get('warteraum') or {}
try: EIN = W['anklopfen2']['s'] + W['gewartetS'] if W.get('eingelassen') else None
except Exception: EIN = None
name = D.rstrip('/').split('/')[-1]
print(f'ICE-PRÜFUNG {name}: Stand {J["host"].get("build", "?")}, Rollen {", ".join(J)}, geplantes Ende {END} s' + (f', Netzlücken {[(g[0], round(g[1]), round(g[2]), g[5]) for g in GAPS]}' if GAPS else ', keine Netzlücke'))
rot, unklar = [], []
E = {'rollen': list(J), 'stand': sorted({J[r].get('build') for r in J}), 'ende': END, 'luecken': []}  # maschinenlesbares Ergebnis (Zeile ERGEBNIS)
OFFERS = {r: [(t, e[1], e[2]) for t, e in ICE[r] if e[0] == 'uf' and e[3] == 'offer' and e[4] is True and t <= END] for r in J}  # (zeit, pc, L|R)

# ---------- (a) RUHE
viol, erlaubt, fetches = [], 0, {}
for r in J:
    first = min(BORN[r].values(), default=None)
    fetches[r] = [t for t, e in ICE[r] if e[0] == 'cfg' and len(e) > 1 and e[1] == 200 and first is not None and first + 10 < t <= END]
for r in J:
    for t, pc, side in OFFERS[r]:
        if side != 'L': continue   # jedes Angebot einmal, beim Anbietenden
        if in_gap(t) or down_before(r, pc, t) or conn_at(r, pc, t - 0.02) != 'connected': erlaubt += 1; continue
        near = [round(t - c, 1) for o in J for c in fetches.get(o, []) if -1 <= t - c <= 10]
        viol.append((round(t, 1), r, pc, (PEER[r].get(pc) or ('?',))[0], min(near, key=abs) if near else None))
nf = {r: len(v) for r, v in fetches.items()}
E.update(abrufe=nf, ruhe_verstoesse=len(viol), erlaubte_neustarts=erlaubt, ruhe='rot' if viol else ('unklar' if sum(nf.values()) < 3 * len(J) else 'ok'))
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

# ---------- (b) ABRUFE und BÜNDEL
dicht = {r: sum(1 for a, b in zip(v, v[1:]) if b - a < 5 and not in_gap(b)) for r, v in fetches.items()}
bundles = []
for r in J:
    per = collections.defaultdict(list)
    for t, pc, side in OFFERS[r]: per[pc].append((t, side))
    for pc, l in per.items():
        l.sort()
        for (a, sa), (b, sb) in zip(l, l[1:]):
            if b - a < 2 and not in_gap(b) and not down_before(r, pc, a): bundles.append((round(a, 1), round(b - a, 2), r, (PEER[r].get(pc) or ('?',))[0], sa + sb))
seen = set(); bund = []
for b in sorted(bundles):   # dasselbe Bündel steht an beiden Enden: einmal zählen
    k = (round(b[0]), tuple(sorted((b[2], b[3]))))
    if k not in seen: seen.add(k); bund.append(b)
E.update(abrufe_dicht=dicht, doppel=len(bund))
if any(dicht.values()) or bund:
    rot.append(f'ABRUFE/BÜNDEL: {sum(dicht.values())} Abrufe dichter als 5 s, {len(bund)} Doppel-Neustarts')
    print(f'ROT  ABRUFE     Abrufe von /api/config je Rolle {nf}, davon dichter als 5 s nach dem vorigen: {dicht}; Doppel-Neustarts (zwei Angebote mit neuem ice-ufrag binnen 2 s auf derselben stehenden Verbindung): {len(bund)}' + (' – erste: ' + ', '.join(f'{a} s {r}↔{o} Abstand {d} s' for a, d, r, o, s in bund[:6]) if bund else ''))
else:
    print(f'OK   ABRUFE     Abrufe von /api/config je Rolle {nf}, keiner dichter als 5 s nach dem vorigen; kein Doppel-Neustart')

# ---------- (c) SETCONFIGURATION
if not any(e[0] == 'sc' for r in J for t, e in ICE[r]):
    print('     SETCONF    kein setConfiguration aufgezeichnet (Messhaken vor 19.12.2026 oder keines aufgerufen)')
    E.update(setconf='keine', setconf_fehl=0, setconf_zahl={})
else:
    fehl = []; summe = collections.Counter()
    for r in J:
        for pc in sorted(BORN[r]):
            ev = [(t, e) for t, e in ICE[r] if e[0] in ('sc', 'uf') and e[1] == pc]
            for i, (t, e) in enumerate(ev):
                if e[0] != 'sc' or t > END: continue
                # K1 ruft setConfiguration vor setRemoteDescription auf: Das fremde Neustart-Angebot steht dann NACH dem Aufruf im
                # Protokoll. Es gilt deshalb jedes fremde Angebot mit neuem ice-ufrag binnen 1,5 s davor oder danach.
                fremd = [tt for tt, x in ev if x[0] == 'uf' and x[2] == 'R' and x[3] == 'offer' and x[4] is True and abs(tt - t) <= 1.5]
                nach = [(tt, x) for tt, x in ev[i + 1:] if x[0] == 'uf' and tt - t <= 2.5]
                o = (PEER[r].get(pc) or ('?',))[0]
                if fremd:      # antwortende Seite
                    summe[(r, 'antwortend')] += 1
                    ans = [(tt, x) for tt, x in ev if x[0] == 'uf' and x[2] == 'L' and x[3] == 'answer' and fremd[0] - 0.01 <= tt <= fremd[0] + 2.5]
                    if not ans or ans[0][1][4] is not True:
                        fehl.append(f'{t:.1f} s {r}→{o}: setConfiguration zur Antwort, aber die Antwort trägt kein neues ice-ufrag'); continue
                    summe[(r, 'antwortend, Antwort mit neuem ice-ufrag')] += 1
                    spaeter = [(tt, x) for tt, x in ev if x[0] == 'uf' and x[2] == 'L' and x[3] == 'offer' and tt > ans[0][0]]
                    if not spaeter: summe[(r, 'danach kein eigenes Angebot mehr')] += 1
                    elif spaeter[0][1][4] is True and not (in_gap(spaeter[0][0]) or down_before(r, pc, spaeter[0][0]) or any(x[0] == 'sc' and 0 <= spaeter[0][0] - tt <= 2.5 and tt > ans[0][0] for tt, x in ev)):
                        fehl.append(f'{spaeter[0][0]:.1f} s {r}→{o}: das nächste eigene Angebot nach der Antwort von {ans[0][0]:.1f} s trägt ein neues ice-ufrag (versteckter Neustart)')
                    elif spaeter[0][1][4] is True: summe[(r, 'nächstes eigenes Angebot war ein eigener, erlaubter Neustart')] += 1
                    else: summe[(r, 'nächstes eigenes Angebot mit demselben ice-ufrag')] += 1
                elif nach and any(x[2] == 'L' and x[3] == 'offer' and x[4] is True for tt, x in nach):
                    summe[(r, 'vor eigenem Neustart')] += 1
                else:
                    summe[(r, 'ohne Neustart')] += 1
                    fehl.append(f'{t:.1f} s {r}→{o}: setConfiguration ohne folgenden Neustart')
    txt = '; '.join(f'{r} {k}: {n}' for (r, k), n in sorted(summe.items()))
    E.update(setconf='rot' if fehl else 'ok', setconf_fehl=len(fehl), setconf_zahl={f'{r} {k}': n for (r, k), n in summe.items()})
    if fehl:
        rot.append(f'SETCONFIGURATION: {len(fehl)} Fehltreffer')
        print(f'ROT  SETCONF    {txt} | ' + '; '.join(fehl[:6]) + (' …' if len(fehl) > 6 else ''))
    else:
        print(f'OK   SETCONF    {txt}')

# ---------- (d) NETZLÜCKE
BAD_CODES = {401, 403, 431, 437, 438, 441}
seiten = collections.Counter()
def pcs_to(r, o): return [p for p, (oo, q) in PEER[r].items() if oo == o]
def flow(r, o, a, b):
    """Zuwachs der von o empfangenen Audiopakete bei r je Zeile in (a, b], über alle Verbindungen des Paars (auch nach einem Neuaufbau)"""
    last = {}; out = []
    for t, row in ROWS[r]:
        d = None
        for p in pcs_to(r, o):
            v = row[p].get('ai') if p in row else None
            if v is None: continue
            if p in last and v > last[p] or p not in last and v > 0: d = (d or 0) + (v - last.get(p, 0))
            elif d is None: d = 0
            last[p] = v
        if a < t <= b: out.append((t, d))
    return out
for r, von, bis, an, aus, art in GAPS:
    if an != 'ok' or aus != 'ok':
        unklar.append(f'NETZLÜCKE {r} {von:.0f} s: Sperre nicht gesetzt oder nicht gelöst ({an}/{aus})')
        print(f'???  NETZLÜCKE  {r} {von:.0f}–{bis:.0f} s: Sperre {an} / Lösen {aus}'); continue
    pcs = [p for p in BORN[r] if p in PEER[r] and conn_at(r, p, von - 0.5) == 'connected']
    if not pcs:
        unklar.append(f'NETZLÜCKE {r} {von:.0f} s: keine verbundene Verbindung'); print(f'???  NETZLÜCKE  {r} {von:.0f}–{bis:.0f} s: keine verbundene Verbindung'); continue
    for pc in pcs:
        o, q = PEER[r][pc]
        w0, w1 = von, bis + 30
        offers = sorted((t, r if s == 'L' else o) for t, p, s in OFFERS[r] if p in pcs_to(r, o) and w0 <= t <= w1)
        cand = {y: sum(1 for t, e in ICE[y] if e[0] == 'cand' and e[1] in pcs_to(y, z) and e[2] == 'relay' and w0 <= t <= w1) for y, z in ((r, o), (o, r))}
        cerr = collections.Counter(e[2] for y, z in ((r, o), (o, r)) for t, e in ICE[y] if e[0] == 'cerr' and e[1] in pcs_to(y, z) and w0 <= t <= w1)
        st = sorted([(round(t - von, 1), r[0] + ':' + k, s) for p in pcs_to(r, o) for t, k, s in states(r, p) if w0 <= t <= w1 + 30 and abs(t - BORN[r].get(p, -99)) > 0.05] +
                    [(round(t - von, 1), o[0] + ':' + k, s) for p in pcs_to(o, r) for t, k, s in states(o, p) if w0 <= t <= w1 + 30 and abs(t - BORN[o].get(p, -99)) > 0.05])
        failed = [x for x in st if x[2] == 'failed']
        rebuilt = sorted(round(t - von, 1) for p, t in BORN[r].items() if p in pcs_to(r, o) and w0 < t <= w1 + 30)
        back = {}
        for lab, y, z in ((f'{o}→{r}', r, o), (f'{r}→{o}', o, r)):
            # erst der Aussetzer (erste Zeile ohne Zuwachs nach Beginn der Lücke), dann die erste Zeile mit Zuwachs danach
            fl = flow(y, z, von, bis + 60); aus = next((i for i, (t, d) in enumerate(fl) if d is None or d <= 0), None)
            if aus is None: back[lab] = 'kein Aussetzer'
            else:
                f = [t for t, d in fl[aus:] if d is not None and d > 0]
                back[lab] = round(f[0] - bis, 1) if f else None
        # Alter der Zugangsdaten dieser Verbindung: seit dem Abruf, dessen Daten sie zuletzt bekam (beim Aufbau oder beim letzten setConfiguration davor)
        age = None
        gesetzt = max([BORN[r][pc]] + [t for t, e in ICE[r] if e[0] == 'sc' and e[1] == pc and t < von])
        c0 = [t for t, e in ICE[r] if e[0] == 'cfg' and len(e) > 1 and e[1] == 200 and t <= gesetzt + 1]
        if c0: age = round(von - c0[-1])
        who = offers[0][1] if offers else None
        if who and 'linux' in (r, o): seiten['Firefox bietet an' if who == 'linux' else 'Firefox antwortet'] += 1
        probleme = []
        if not offers: probleme.append('kein Neustart-Angebot')
        if offers and not (cand[r] or cand[o]): probleme.append('keine frischen Relais-Kandidaten')
        if any(c in BAD_CODES for c in cerr): probleme.append('Kandidatenfehler ' + ', '.join(str(c) for c in sorted(cerr) if c in BAD_CODES))
        if failed: probleme.append('failed nach ' + ', '.join(f'{x[0]} s ({x[1][0]})' for x in failed[:3]))
        if rebuilt: probleme.append('Verbindung neu aufgebaut nach ' + ', '.join(f'{x} s' for x in rebuilt))
        if any(b - a < 2 for (a, _), (b, _) in zip(offers, offers[1:])): probleme.append('zwei Neustarts binnen 2 s')
        late = [k for k, v in back.items() if v is None or (v != 'kein Aussetzer' and v > 20)]
        if late: probleme.append('Ton nicht binnen 20 s nach der Lücke zurück: ' + ', '.join(f'{k} {back[k]}' for k in late))
        txt = (f'{r}↔{o} Lücke {von:.0f}–{bis:.0f} s ({art}): Neustart {"von " + who + " bei +" + str(round(offers[0][0] - von, 1)) + " s" if offers else "fehlt"} ({len(offers)} Angebote), '
               f'frische Relais-Kandidaten {r} {cand[r]} / {o} {cand[o]}, Kandidatenfehler {dict(cerr) or "keine"}, Ton zurück (s nach dem Ende der Lücke, negativ = schon in der Lücke) {back}, Zugangsdaten beim Beginn der Lücke {age} s alt')
        E['luecken'].append(dict(rolle=r, gegen=o, von=von, bis=bis, art=art, angebote=len(offers), wer=who, kandidaten=cand, fehler={str(k): v for k, v in cerr.items()}, failed=len(failed), neuaufbau=len(rebuilt), ton=back, alter=age, probleme=probleme))
        if probleme:
            rot.append(f'NETZLÜCKE {r}↔{o} {von:.0f} s: ' + '; '.join(probleme)); print('ROT  NETZLÜCKE  ' + txt + ' | ' + '; '.join(probleme))
        else:
            print('OK   NETZLÜCKE  ' + txt)
        if VERB: print('       Zustände (s nach Beginn; erster Buchstabe = Rolle): ' + ' '.join(f'+{a}:{k}={s}' for a, k, s in st))
E['firefox_rollen'] = dict(seiten)
if GAPS and 'linux' in J:
    print(f'     Firefox-Rollen beim ersten Neustart nach den Lücken: {dict(seiten) or "keine Firefox-Verbindung betroffen"}')

# ---------- (e) 486
print('     486 je Rolle (Einlass des Firefox-Gasts −2 bis +25 s / in Netzlücken / in Ruhe), dazu andere Kandidatenfehler:')
for r in J:
    e486 = [t for t, e in ICE[r] if e[0] == 'cerr' and e[2] == 486 and t <= END]
    a = sum(1 for t in e486 if EIN is not None and EIN - 2 <= t <= EIN + 25)
    g = sum(1 for t in e486 if in_gap(t) and not (EIN is not None and EIN - 2 <= t <= EIN + 25))
    other = collections.Counter(e[2] for t, e in ICE[r] if e[0] == 'cerr' and e[2] != 486)
    tot = collections.Counter()
    for k, n in ((J[r].get('hook') or {}).get('cerr') or {}).items(): tot[k.split('|')[1]] += n
    E.setdefault('e486', {})[r] = [a, g, len(e486) - a - g]
    print(f'       {r}: {a} / {g} / {len(e486) - a - g}' + (f'; andere mit Zeit {dict(other)}' if other else '') + (f'; Zähler des Hakens {dict(tot)}' if tot else '') + (' (Safari meldet keine Kandidatenfehler)' if r == 'mac' else ''))

E['runner'] = {r: J[r].get('runner') for r in J}; E['test'] = {r: J[r].get('iceTest') for r in J}
print('ERGEBNIS ' + json.dumps(E, ensure_ascii=False))
if rot:
    print('ICE-PRÜFUNG: ROT – ' + '; '.join(rot)); sys.exit(1)
if unklar:
    print('ICE-PRÜFUNG: nicht prüfbar – ' + '; '.join(unklar)); sys.exit(2)
print('ICE-PRÜFUNG: bestanden'); sys.exit(0)
