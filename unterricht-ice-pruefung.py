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
#  (d) NETZLÜCKE (Eingaben luecke_host / luecke_gast): Jede Verbindung des betroffenen Runners muss von der App selbst genau
#      einmal neu gestartet werden (Angebot mit neuem ice-ufrag, kein zweites binnen 2 s), beide Enden müssen dafür auf dieser
#      Verbindung frische Relais-Kandidaten sammeln, ohne Kandidatenfehler der Art "Zugangsdaten abgelehnt" (401, 403, 431,
#      437, 438, 441), nach dem Ende der Lücke darf kein "failed" kommen, und der Ton muss in beiden Richtungen spätestens
#      20 s nach dem Ende der Lücke wieder laufen. Nur berichtet (Kriterien vom 19.12.2026 01:18): ein Neuaufbau der Verbindung
#      nach dem Neustart und ein "failed" während der Sperre. Dazu: wer anbietet (Firefox als antwortende oder anbietende
#      Seite), wie alt die Zugangsdaten der Verbindung an beiden Enden waren (abgelaufen?) und das nächste eigene Angebot der
#      antwortenden Seite (ohne neuen ice-ufrag?).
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
# Abbau einer Verbindung = removeTrack ihrer Tonspur (der Kamera-Schalter nimmt nur die Bildspur aus einer lebenden Verbindung)
GONE = {r: {e[2]: rel(r, e[0]) for e in J[r].get('ev') or [] if e[1] == 'spur' and e[3] == 'removeTrack' and (len(e) < 5 or e[4] != 'video')} for r in J}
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
# Ausgewertet wird die Verbindung, die beim Beginn der Lücke stand ("alt"), getrennt von einer danach neu aufgebauten ("neu"):
# Eine neu aufgebaute Verbindung bekommt ihre Zugangsdaten ohnehin frisch und beweist für den Neustart nichts.
# ROT: kein Neustart-Angebot auf der alten Verbindung, mehr als eines, zwei binnen 2 s (auf irgendeiner Verbindung des Paars),
#      ein Ende ohne frische Relais-Kandidaten auf der neu gestarteten Verbindung, Kandidatenfehler "Zugangsdaten abgelehnt",
#      "failed" NACH dem Ende der Lücke, Ton nicht binnen 20 s nach dem Ende der Lücke zurück.
# NUR BERICHTET (Kriterien vom 19.12.2026 01:18): Neuaufbau der Verbindung nach dem Neustart (mit Abstand zum Neustart-Angebot
#      und dem, was Sitzungsprotokoll und Datenkanäle davon zeigen) und "failed" WÄHREND der Sperre, getrennt nach gesperrtem
#      und freiem Ende.
BAD_CODES = {401, 403, 431, 437, 438, 441}
seiten = collections.Counter()
STILL = {'guest', 'sync-check', 'audio-route', 'video-need', 'video-ceiling', 'pcm-channel'}
LOGS = {r: [(rel(r, e[0]), str(e[2]), str(e[3]) if len(e) > 3 else '') for e in J[r].get('ev') or [] if e[1] == 'log' and e[2] not in STILL] for r in J}
SDPF = {r: [(rel(r, e[0]), e[2:]) for e in J[r].get('ev') or [] if e[1] == 'sdp-fehler'] for r in J}   # vom Browser abgelehnte Beschreibung: pc, sld|srd, Typ, Art, Fehlername
DK = {r: [(rel(r, e[0]), e[2:]) for e in J[r].get('ev') or [] if e[1] == 'dk'] for r in J}   # Datenkanal zu oder Fehler: pc, Name, Art, Signalzustand, Verbindungszustand
CFG = {r: [(t, e) for t, e in ICE[r] if e[0] == 'cfg' and len(e) > 1 and e[1] == 200] for r in J}
def pcs_to(r, o): return [p for p, (oo, q) in PEER[r].items() if oo == o]
def zugang(y, p, t):
    """Zugangsdaten, die die Verbindung p der Rolle y zur Zeit t trägt: (Zeit des Abrufs, Ablaufzeit), beide in s seit Start."""
    gesetzt = max([BORN[y].get(p, -9e9)] + [tt for tt, e in ICE[y] if e[0] == 'sc' and e[1] == p and tt < t])
    c0 = [(tt, e) for tt, e in CFG[y] if tt <= gesetzt + 1]
    if not c0: return None, None
    tt, e = c0[-1]
    return tt, tt + (e[6] / 1000 if len(e) > 6 and isinstance(e[6], (int, float)) else 600)
def kurz(k, v):
    try: d = json.loads(v)
    except Exception: d = None
    if not isinstance(d, dict): return k
    return k + '(' + ','.join(f'{a}={d[a]}' for a in ('phase', 'source', 'reason', 'state', 'attempt', 'downMs', 'sinceRestartMs') if a in d) + ')'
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
        alt = {r: pc, o: q}; paar = ((r, o), (o, r))
        gen = lambda y, p: 'alt' if p == alt[y] else 'neu'
        # Neustart-Angebote je Verbindung (Schlüssel: pc am Ende r), jedes einmal bei der Seite, die es gestellt hat
        per = collections.defaultdict(list)
        for y, z in paar:
            for t, p, s in OFFERS[y]:
                if s == 'L' and p in pcs_to(y, z) and w0 <= t <= w1: per[p if y == r else PEER[y][p][1]].append((t, y))
        for l in per.values(): l.sort()
        ang_alt = per.get(pc, [])
        ang_neu = sorted(x for k, l in per.items() if k != pc for x in l)
        dicht = [round(b[0] - a[0], 2) for l in per.values() for a, b in zip(l, l[1:]) if b[0] - a[0] < 2]
        who = ang_alt[0][1] if ang_alt else None
        # der erste Neustart, wie ihn jedes Ende auf der alten Verbindung sah (eigene Uhr): eigenes oder fremdes Angebot mit neuem ice-ufrag
        tr = {y: next((t for t, p, s in OFFERS[y] if p == alt[y] and w0 - 0.5 <= t <= w1 + 0.5), None) for y in (r, o)}
        kand_alt = {y: (sum(1 for t, e in ICE[y] if e[0] == 'cand' and e[1] == alt[y] and e[2] == 'relay' and w0 <= t <= w1) if ang_alt else 0) for y in (r, o)}
        kand_neu = {y: sum(1 for t, e in ICE[y] if e[0] == 'cand' and e[1] != alt[y] and e[1] in pcs_to(y, z) and e[2] == 'relay' and w0 <= t <= w1) for y, z in paar}
        cand = {y: kand_alt[y] + kand_neu[y] for y in (r, o)}
        cerr = collections.Counter(e[2] for y, z in paar for t, e in ICE[y] if e[0] == 'cerr' and e[1] in pcs_to(y, z) and w0 <= t <= w1)
        cerr_alt = collections.Counter(e[2] for y in (r, o) for t, e in ICE[y] if e[0] == 'cerr' and e[1] == alt[y] and w0 <= t <= w1)
        st = sorted([(round(t - von, 1), y[0] + ':' + k, s) for y, z in paar for p in pcs_to(y, z) for t, k, s in states(y, p) if w0 <= t <= w1 + 30 and abs(t - BORN[y].get(p, -99)) > 0.05])
        # failed: Zeit seit Beginn der Lücke, Ende, Verbindung, während der Sperre oder danach (ice und conn melden dasselbe: einmal)
        fl = []
        for y, z in paar:
            for p in pcs_to(y, z):
                vor = None
                for t, k, s in states(y, p):
                    if s != 'failed' or not w0 <= t <= bis + 60: continue
                    if vor is not None and t - vor < 0.3: continue
                    vor = t; fl.append([round(t - von, 2), y, gen(y, p), 'sperre' if t <= bis else 'danach'])
        fl.sort()
        f_nach = [x for x in fl if x[3] == 'danach']
        f_gesperrt = [x for x in fl if x[3] == 'sperre' and x[1] == r]
        f_frei = [x for x in fl if x[3] == 'sperre' and x[1] != r]
        # Neuaufbau: Abbau der alten Verbindung je Ende (eigene Uhr) und neue Verbindungen des Paars
        ab = {y: GONE[y][alt[y]] for y in (r, o) if alt[y] in GONE[y] and w0 <= GONE[y][alt[y]] <= bis + 60}
        rebuilt = sorted(round(t - von, 1) for p, t in BORN[r].items() if p in pcs_to(r, o) and p != pc and w0 < t <= bis + 60)
        nb = None
        if ab or rebuilt:
            erst = min(ab, key=ab.get) if ab else None
            nach = round(ab[who] - ang_alt[0][0], 2) if who in ab else (round(ab[erst] - tr[erst], 2) if erst and tr.get(erst) is not None else None)
            hin = []; kan = []; abg = []
            for y in (r, o):
                ta = ab.get(y)
                if ta is None: continue
                hin += [f'{y} {t - ta:+.2f} s {kurz(k, v)}' for t, k, v in LOGS[y] if ta - 1.5 <= t <= ta + 0.05]
                # eine Beschreibung, die der Browser kurz vor dem Abbau ablehnte (ssl-role, dtls-role, extmap-reassignment: die App baut dann neu auf)
                abg += [f'{y} {t - ta:+.2f} s {e[1]} {e[2]} abgelehnt: {e[3]} ({e[4]})' for t, e in SDPF[y] if e[0] == alt[y] and ta - 1.5 <= t <= ta + 0.3]
                # ein Datenkanal, der zugeht, solange die Verbindung selbst noch nicht geschlossen wurde (Signalzustand nicht "closed"), ging dem Abbau voraus
                kan += [f'{y} {t - ta:+.2f} s {e[1]} {e[2]}' for t, e in DK[y] if e[0] == alt[y] and e[2] in ('close', 'error') and w0 <= t <= ta + 0.5 and (len(e) < 4 or e[3] != 'closed')]
            nb = dict(nach_beginn=round(min(ab.values()) - von, 2) if ab else (rebuilt[0] if rebuilt else None), nach_neustart=nach, zuerst=erst, protokoll=hin[:8], kanal=kan[:6], abgelehnt=abg[:4],
                      kanal_aufgezeichnet=all(DK[y] for y in (r, o)))
        # Ton: erst der Aussetzer (erste Zeile ohne Zuwachs nach Beginn der Lücke), dann die erste Zeile mit Zuwachs danach
        back = {}; fehlt = {}
        for lab, y, z in ((f'{o}→{r}', r, o), (f'{r}→{o}', o, r)):
            alle = flow(y, z, von - 12, bis + 60); f2 = [x for x in alle if x[0] > von]
            a0 = next((i for i, (t, d) in enumerate(f2) if d is None or d <= 0), None)
            if a0 is None: back[lab] = 'kein Aussetzer'; continue
            good = [(i, t) for i, (t, d) in enumerate(f2) if i > a0 and d is not None and d > 0]
            back[lab] = round(good[0][1] - bis, 1) if good else None
            davor = [t for t, d in alle if t < f2[a0][0]]
            letzte = f2[good[0][0] - 1][0] if good else f2[-1][0]
            # Zeile davor, erste und letzte Zeile ohne Zuwachs, erste Zeile mit Zuwachs danach (s seit Beginn der Lücke): Der Ton fehlte
            # mindestens von der ersten bis zur letzten Zeile ohne Zuwachs und höchstens von der Zeile davor bis zur Zeile mit Zuwachs
            fehlt[lab] = [round((davor[-1] if davor else von) - von, 1), round(f2[a0][0] - von, 1), round(letzte - von, 1), round(good[0][1] - von, 1) if good else None]
        # Zugangsdaten der alten Verbindung beim Beginn der Lücke, an beiden Enden; und wie alt der letzte Abruf beim Neustart war
        zg = {y: zugang(y, alt[y], von) for y in (r, o)}
        alter = {y: (round(von - zg[y][0]) if zg[y][0] is not None else None) for y in (r, o)}
        ablauf = {y: (round(zg[y][1], 1) if zg[y][1] is not None else None) for y in (r, o)}
        abgelaufen = {y: (zg[y][1] is not None and von > zg[y][1]) for y in (r, o)}
        frisch = {y: (round(tr[y] - max([tt for tt, e in CFG[y] if tt <= tr[y] + 0.5] or [tr[y]]), 1) if tr.get(y) is not None else None) for y in (r, o)}
        sc = {y: [round(t - von, 2) for t, e in ICE[y] if e[0] == 'sc' and e[1] == alt[y] and w0 <= t <= w1] for y in (r, o)}
        # das nächste eigene Angebot der antwortenden Seite nach ihrer Antwort auf den Neustart (alte Verbindung)
        p7 = None
        if who:
            A = o if who == r else r; pA = alt[A]
            uf = [(t, e) for t, e in ICE[A] if e[0] == 'uf' and e[1] == pA and e[2] == 'L' and tr[A] is not None and t >= tr[A] - 0.05]
            ans = next(((t, e) for t, e in uf if e[3] == 'answer' and t <= tr[A] + 2.5), None)
            # setConfiguration der antwortenden Seite unmittelbar vor ihrer Antwort: vom Eintreffen des Neustart-Angebots bis zur Antwort
            scz = [t for t, e in ICE[A] if e[0] == 'sc' and e[1] == pA and tr[A] is not None and tr[A] - 0.3 <= t <= (ans[0] if ans else tr[A] + 2.5) + 0.02]
            p7 = dict(seite=A, antwort_neu=(ans[1][4] is True) if ans else None, naechstes='keines', bei=None, erlaubte=0, ersetzt=A in ab or bool(rebuilt),
                      sc=bool(scz), sc_vor_antwort=(round(ans[0] - scz[-1], 3) if scz and ans else None))
            for t, e in uf:
                if e[3] != 'offer' or ans is None or t <= ans[0] or t > END: continue
                if e[4] is True and (down_before(A, pA, t) or conn_at(A, pA, t - 0.02) != 'connected'): p7['erlaubte'] += 1; continue
                p7['naechstes'] = 'neu' if e[4] is True else 'gleich'; p7['bei'] = round(t - von, 1); break
        if who and 'linux' in (r, o): seiten['Firefox bietet an' if who == 'linux' else 'Firefox antwortet'] += 1
        probleme = []; hinweise = []
        if not ang_alt: probleme.append('kein Neustart-Angebot auf der Verbindung' + (', stattdessen neu aufgebaut' if nb else ''))
        elif len(ang_alt) > 1: probleme.append(f'{len(ang_alt)} Neustart-Angebote statt genau einem (Abstände {[round(b[0] - a[0], 2) for a, b in zip(ang_alt, ang_alt[1:])]} s)')
        if dicht: probleme.append(f'zwei Neustart-Angebote binnen 2 s (Abstand {dicht} s)')
        ohne = [y for y in (r, o) if ang_alt and not kand_alt[y]]
        if ohne and nb: hinweise.append(f'ohne frische Relais-Kandidaten auf der neu gestarteten Verbindung: {", ".join(ohne)} (der Neuaufbau kam nach {nb["nach_neustart"]} s dazwischen)')
        elif ohne: probleme.append('keine frischen Relais-Kandidaten bei ' + ', '.join(ohne))
        if any(c in BAD_CODES for c in cerr): probleme.append('Kandidatenfehler ' + ', '.join(str(c) for c in sorted(cerr) if c in BAD_CODES))
        if f_nach: probleme.append('failed nach dem Ende der Lücke: ' + ', '.join(f'+{x[0]} s {x[1]}' for x in f_nach[:3]))
        late = [k for k, v in back.items() if v is None or (v != 'kein Aussetzer' and v > 20)]
        if late: probleme.append('Ton nicht binnen 20 s nach der Lücke zurück: ' + ', '.join(f'{k} {back[k]}' for k in late))
        if f_gesperrt: hinweise.append('failed am gesperrten Ende während der Sperre: ' + ', '.join(f'+{x[0]} s' for x in f_gesperrt[:3]))
        if f_frei: hinweise.append('failed am freien Ende während der Sperre: ' + ', '.join(f'+{x[0]} s {x[1]}' for x in f_frei[:3]))
        if nb: hinweise.append(f'Verbindung neu aufgebaut {nb["nach_neustart"]} s nach dem Neustart-Angebot (+{nb["nach_beginn"]} s), zuerst abgebaut bei {nb["zuerst"]}; Protokoll: {"; ".join(nb["protokoll"]) or "nichts"}; Datenkanal vorher zu: {"; ".join(nb["kanal"]) or ("nein" if nb["kanal_aufgezeichnet"] else "nicht aufgezeichnet")}; abgelehnte Beschreibung: {"; ".join(nb["abgelehnt"]) or "keine aufgezeichnet"}')
        txt = (f'{r}↔{o} Lücke {von:.0f}–{bis:.0f} s ({art}): Neustart {"von " + who + " bei +" + str(round(ang_alt[0][0] - von, 1)) + " s" if ang_alt else "fehlt"} ({len(ang_alt)} Angebote auf der alten, {len(ang_neu)} auf neu aufgebauten Verbindungen), '
               f'frische Relais-Kandidaten auf der neu gestarteten Verbindung {r} {kand_alt[r]} / {o} {kand_alt[o]} (auf neu aufgebauten {kand_neu[r]} / {kand_neu[o]}), Kandidatenfehler {dict(cerr) or "keine"}, '
               f'Ton zurück (s nach dem Ende der Lücke, negativ = schon in der Lücke) {back}, Zugangsdaten beim Beginn der Lücke {alter} s alt (abgelaufen: {abgelaufen}), letzter Abruf beim Neustart {frisch} s alt, setConfiguration {sc}')
        E['luecken'].append(dict(rolle=r, gegen=o, pc=pc, gegen_pc=q, von=von, bis=bis, art=art, angebote=len(ang_alt), angebote_neu=len(ang_neu), wer=who, neustarts=[[round(t - von, 2), y] for t, y in ang_alt], dicht=dicht,
                                 kandidaten=cand, kand_alt=kand_alt, kand_neu=kand_neu, fehler={str(k): v for k, v in cerr.items()}, fehler_alt={str(k): v for k, v in cerr_alt.items()},
                                 failed=len(fl), failed_liste=fl, neuaufbau=len(rebuilt), neuaufbau_info=nb, ton=back, ton_fehlt=fehlt, alter=alter[r], alter_enden=alter, ablauf=ablauf, abgelaufen=abgelaufen,
                                 abruf_beim_neustart=frisch, sc=sc, p7=p7, probleme=probleme, hinweise=hinweise))
        if probleme:
            rot.append(f'NETZLÜCKE {r}↔{o} {von:.0f} s: ' + '; '.join(probleme)); print('ROT  NETZLÜCKE  ' + txt + ' | ' + '; '.join(probleme))
        else:
            print('OK   NETZLÜCKE  ' + txt)
        for h in hinweise: print('       nur berichtet: ' + h)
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

E['sc_je_rolle'] = {r: sum(1 for t, e in ICE[r] if e[0] == 'sc') for r in J}
E['sdp_fehler'] = [[r, round(t, 1)] + list(e) for r in J for t, e in SDPF[r] if t <= END]
if E['sdp_fehler']: print('     vom Browser abgelehnte Beschreibungen (Rolle, s, pc, Aufruf, Typ, Art, Fehlername): ' + '; '.join(' '.join(str(x) for x in z) for z in E['sdp_fehler'][:12]))
E['runner'] = {r: J[r].get('runner') for r in J}; E['test'] = {r: J[r].get('iceTest') for r in J}
print('ERGEBNIS ' + json.dumps(E, ensure_ascii=False))
if rot:
    print('ICE-PRÜFUNG: ROT – ' + '; '.join(rot)); sys.exit(1)
if unklar:
    print('ICE-PRÜFUNG: nicht prüfbar – ' + '; '.join(unklar)); sys.exit(2)
print('ICE-PRÜFUNG: bestanden'); sys.exit(0)
