# 80/20 Connect – Windows-Test
Nur Testskripte. Installiert das Windows-Paket und prüft Raumbeitritt, Bildschirmfreigabe und Steuerung in einem Wegwerfraum. Kein App-Quelltext.

## Audio-Latenz (latency.mjs, Workflow `latency`)
Misst die Audio-Latenz Hin und zurück eines Connect-Anrufs: Messton am Host, Schleife im Gast, Kreuzkorrelation am Host; direkt und über den Relay-Server, mit netem-Phasen. Ausgabe je Lauf: eine Zeile `LATENZ {json}` und eine Tabelle. `weak-net` startet einen kurzen Latenz-Job mit (Eingabe `latency: 0` schaltet ihn ab). Vor einem Push `node hookcheck.mjs` ausführen.

## Gastzahl-Grenze (gaeste.mjs, Workflow `gaeste`)
Host + N Gäste in einem Raum der Testadresse, je ein Chrome pro ubuntu-Runner, Fake-Kamera 720p (y4m mit Rauschen) und Fake-Ton. Misst Beitritt, erstes Bild/Ton, fps/Auflösung, Freezes, HD-Lücke/Opus-concealment, Uplink und Runner-CPU; Tabelle in der Step Summary des Jobs `report`. Eingaben: `n`, `audio_mode=opus`, `stage=host` (Krone auf Host-Kamera). Bericht 6.12.: `connect-probe/gaestegrenze-2026-12-06.md`.

## App-Downloads wirklich installieren (dl/, Workflow `downloads`)
Jede Nacht 02:47 UTC. Klickt auf www.8020musicschool.com jeden öffentlichen App-Download mit der echten Maus an. Neue, geänderte, zuletzt fehlgeschlagene und über eine Woche alte Ziele werden zusätzlich installiert und gestartet: Mac (Apple-Chip und Intel), Windows (Server 2025 und 11 ARM), Android-Emulator. Am iPhone-Simulator werden jede Nacht die Seiten in Safari angetippt und die Web-Apps vom Home-Bildschirm gestartet (`dl/ios`).
- Ergebnis: Zweig `downloads-status`, Datei `latest.json`. `problems` = echte Produktfehler, `notes` = Störungen des Testrechners (Präfix `RUNNER:`). Bilder: Artefakte des Laufs, 30 Tage.
- Von Hand: `gh workflow run downloads -f all=true` (alles) oder `-f only=clavier-mac`.
- Kein Anmelden, kein Raum, kein Kauf. Keine Geheimnisse im Repo.
