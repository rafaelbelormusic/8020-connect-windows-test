# 80/20 Connect – Windows-Test
Nur Testskripte. Installiert das Windows-Paket und prüft Raumbeitritt, Bildschirmfreigabe und Steuerung in einem Wegwerfraum. Kein App-Quelltext.

## Audio-Latenz (latency.mjs, Workflow `latency`)
Misst die Audio-Latenz Hin und zurück eines Connect-Anrufs: Messton am Host, Schleife im Gast, Kreuzkorrelation am Host; direkt und über den Relay-Server, mit netem-Phasen. Ausgabe je Lauf: eine Zeile `LATENZ {json}` und eine Tabelle. `weak-net` startet einen kurzen Latenz-Job mit (Eingabe `latency: 0` schaltet ihn ab). Vor einem Push `node hookcheck.mjs` ausführen.
