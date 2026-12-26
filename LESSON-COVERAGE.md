# Unterrichtsabdeckung und Freigabe

Der [grüne Lauf des bisherigen Tors](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51810260905) prüfte 43 Bedingungen mit Linux-Chrome als Gastgeber, Linux-Firefox, Windows-Chrome und Safari auf einem virtuellen Mac. Android war übersprungen. Der Safari-Gast verwendete 48 kHz und einen Testoszillator. Die Taktprüfung verglich zwei Werte über den ganzen Lauf. Die Videoauswertung zählte dekodierte Bilder im Mittel. Sie prüfte keine sichtbare Bildänderung auf der Gastkachel des Gastgebers. Die separate Browser-Matrix betrachtete vor allem das Bild beim Gast und den höchsten gemessenen Audiopegel. Ein fehlendes Gastbild beim Gastgeber, kurze Audioaussetzer und ein vorübergehender Taktfehler konnten deshalb durchrutschen. Der Download und die nativen Handy-Apps lagen außerhalb dieses Laufs.

## Zuordnung der Testwege

| Unterrichtssituation | Bisher | In diesem Zweig | Grenze |
| --- | --- | --- | --- |
| Mac-App als Gastgeber | Optional in `unterricht.yml` | Im Freigabetor Pflicht. Mac-App auch in den Safari-/Wechseltests. | Cloud-Mac mit Testmedien. Physisches Audiointerface, Kameratreiber, Hardware-Encoder und echte Systemfreigaben getrennt prüfen. |
| Safari auf dem Mac | Gastrolle und beidseitiger Testton im bisherigen Unterrichtslauf | Mindestens 120 s bei gemessenen 44,1 kHz. Beidseitiger Pegel, Tonhöhe, Takt, Jitterpuffer, verdeckte Samples und sichtbares Kamerabild. Kameraauflösung am Empfänger von 640 × 480 auf 1280 × 960 prüfen. | Der Test erzeugt den Sollton, erzwingt die Kontext-Abtastrate und verwendet für den Auflösungswechsel eine Testkamera. USB/CoreAudio, Browserversion und alternder Takt echter Geräte bleiben Praxistests. |
| Chrome auf dem Mac | Separater Browser-Test mit Browser-Host | Dieselbe Einladung nach Safari dreimal benutzen. Pro Beitritt jeweils beide Empfangsrichtungen auswerten. | Browser-Testgeräte messen den Betriebssystem-Treiber nicht. |
| Firefox auf dem Mac | Separater Browser-Test | Browser-Matrix auf beiden Seiten um Bildinhalt ergänzt. | Die Firefox-Bahn verwendet weiterhin einen Browser-Host. |
| Chrome und Edge auf Windows | Chrome im Unterrichtstest, Edge separat | Browser-Matrix auf beiden Seiten um Bildinhalt ergänzt. | Die Edge-Bahn verwendet weiterhin einen Browser-Host. |
| iPhone und iPad im Browser | iPad-ähnlicher WebKit-Lauf separat | iPhone-WebKit → Safari → Chrome → iPad-WebKit in einem Raum, aufeinanderfolgende Gäste. | WebKit-Geräteprofile und Testmedien. Mobile Safari, reale Freigaben, Drehung und Unterbrechungen zusätzlich auf echten Geräten. |
| Android im Browser | Chrome im Emulator optional | Im Freigabetor Pflicht. | Kein physisches Android, keine Aussage zu dessen Bluetooth-Audio, Hardware und Stromsparregeln. |
| iPhone-App und Android-App | Kein 45-Minuten-Lauf im Tor | Tor verlangt je einen Nachweis aus einer installierten App, 45 Minuten gemeinsamen Unterricht mit durchgehendem Empfang je Richtung und bedientem Vollbild. Fehlt der Nachweis, scheitert die Freigabe. | Der Produzent für diese Nachweise braucht cloudseitig steuerbare Geräte, passende native Build-Artefakte und zwei Medienmessungen. Die Abnahme dieses Aufbaus ist offen. |
| iPad-App | Kein eigener Lauf | Der iPhone-Simulator ersetzt diesen Nachweis nicht. | Eigener iPad-Lauf und physische Prüfung offen. |
| Langsamer Schülerrechner und schwaches Netz | Diagnoselauf für Netzstörung, Ergebnis ohne verbindliche Grenzprüfung | Separater Linux-Lauf. Browser-CPU 4× gedrosselt, echter UDP-Verkehr über `netem` mit 35 ± 15 ms, 1 % Paketverlust und 1,8 Mbit/s. Geformte Paketanzahl wird geprüft. | Der Linux-Lauf prüft Chrome gegen Chrome. Safari und echte WLAN-/Mobilfunkübergänge bleiben eigene Fälle. |
| Kamera kann nicht öffnen | Vereinzelte Diagnosen | Browserfehler `NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError` und echte Auswahl einer nicht mehr gültigen Gerätekennung. Gast braucht eine passende Handlungsanweisung, Gastgeber einen sichtbaren Kamerahinweis. | Kamera-Fehler gezielt an der Browser-Schnittstelle. OS-Meldungen und Mikrofonvarianten separat prüfen. |
| Download und Installation | Separater Nachtlauf | Kandidatengebundenes Tor prüft Klick, übereinstimmende Dateiprüfsummen, Installation und Raumbeitritt in Safari und Chrome. | A624 führt den Erzeuger und die Abnahme dieses Nachweises. Bis dahin bleibt das Tor rot. |

## Grenzwerte und Auswertung

- Das Zeitfenster läuft mindestens 120 s bei Safari und dem Drosselversuch, 20 s je Chrome-Beitritt, 45 min je installierter Handy-App. Die Messung fordert vollständige Zeitreihen. Aufeinanderfolgende Abtastungen müssen innerhalb von 3 s liegen. Ein kurzer guter Ausschnitt kann einen fehlenden Teil der Messung nicht ausgleichen.
- Tonhöhe innerhalb ±10 Cent in mindestens 90 % der Testtonfenster, wie in der bisherigen Unterrichtsmessung. Der Testton muss über −50 dBFS ankommen. Spitzen dürfen −0,1 dBFS nicht erreichen. Mehr als rund zwei Sekunden ohne Testton oder gehäufte Signalsprünge zählen als Fehler. Die Werte gelten für den absichtlich durchgehend gesendeten Testton.
- Die Audio-Uhr darf insgesamt höchstens 0,3 % von der Browseruhr abweichen. Über 5 s gilt 1 %, damit zeitweilige Stopps auch bei späterem Aufholen auffallen. App-Uhr und Messuhr werden getrennt geprüft.
- Jitterpuffer je Messrichtung höchstens 250 ms im 95. Perzentil, maximal 500 ms. So bleibt der weit über dem Ziel liegende 800-ms-Zustand erkennbar. Vom Empfänger ersetzte Audiosamples höchstens 1 % im 95. Perzentil und 5 % im Maximum. Fehlende Browserzähler ergeben fehlende Abdeckung.
- Sichtbares Remote-Video muss sich in den Empfänger-Pixeln ändern und bei normalem Netz mindestens 10 Bilder/s erreichen. Am gedrosselten Anschluss sind mindestens 2 Bilder/s gefordert, damit eine adaptive Reduktion möglich bleibt, ein Standbild aber durchfällt.
- Bei kontrollierten Defekten müssen die passenden Fehlercodes aus dem Auswerter kommen. Weder Abbruch der Testinfrastruktur noch ein fehlender Bericht sind Nachweise für einen Produktfehler.

## Lokaler Wächter einer echten Stunde

Zusammenfassung nach der Stunde:

```sh
node lesson-quality.mjs session "/lokal/Unterricht-Verlauf.jsonl"
```

Während des Unterrichts, mit laufend geschriebenem Gastgeberprotokoll:

```sh
tail -n +1 -F "/lokal/Unterricht-Verlauf.jsonl" | node lesson-quality.mjs session -
```

`--expect-media` nur anhängen, wenn alle Gäste bewusst Kamera und Mikrofon eingeschaltet haben sollen. Damit meldet der Wächter auch ab dem ersten Beitritt fehlende Audio-Pakete und fehlende Kameradaten. Ohne diese Angabe beobachtet er den Einbruch eines bereits bestätigten Kamerasignals, gemeldete stumme Wiedergabe, verlorene Mikrofonquellen, hohe Puffer, verdeckte Audioverluste und Taktstörungen. Eingaben bleiben lokal. Die Ausgabe enthält nur numerische Slots, Zeitabstände und feste Fehlercodes. Fehlende Telemetrie beansprucht keinen Hör- oder Sichtnachweis.

## Verbindliches Tor

`unterricht.yml` erwartet einen exakten Build und das Kandidatenpaket, das vollständige Unterrichtsergebnis mit Mac-App, Linux, Windows, Safari und Android-Browser, die Browser- und Störungsmatrix sowie die nativen Handy- und Installationsnachweise für denselben Build. Ein Lauf ohne diese Nachweise ist Diagnose und bleibt als Release-Tor rot. Ein unbewerteter Test und ein nicht gestarteter Job zählen gleichermaßen als fehlender Nachweis.

Die Schnittstelle für die Produzenten ist in `lesson-release-gate.mjs` und `test/lesson-release-gate.test.mjs` beschrieben. Erwartete öffentliche CI-Artefakte enthalten ausschließlich synthetische Messwerte. Für den Handytest erwartet das Tor `mobile-ios-{attempt}` und `mobile-android-{attempt}` aus `mobile-app-lesson.yml`; für A624 `download-gate-{attempt}` aus A624s `download-entries.yml` ([laufende Download- und Alt-Mac-Probe](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51944952287)). Deren Bericht über Seitenklicks und die alte Mac-App reicht erst nach Zuordnung von geprüfter Paketdatei, Installation, Raumbeitritt und Server-Build für das Freigabetor. Die Job-Ausführung, korrekte Workflow-Quelle, Übereinstimmung mit dem Kandidaten und Messwerte werden getrennt geprüft. Für beide Handy-Berichte stammen Start und Ende aus der Uhr des Testgastgebers und dieselbe zufällige Nachweis-ID aus demselben Testlauf. Die Nachweis-ID enthält keine Raumkennung.

## Nachweise für den Ausgangsstand

- [Fünf Kamera-Fehler im Browser auf `595ef2e9`](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51943388765). Die Fehler wurden beim tatsächlichen Gerätezugriff erzeugt. Die Testgäste wurden eingelassen. In allen fünf Fällen fehlte die erwartete Meldung auf beiden Seiten.
- [Gedrosselter Browser auf `595ef2e9`](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51943172592). Die 120-Sekunden-Messung lief durch. Beim Gast wurden 14 Signalsprünge in 119 Audiofenstern beobachtet. Das beweist keinen hörbaren Aussetzer auf einem realen Lautsprecher.
- Auf dem Fixstand `1ad872a6` liefen dieselben fünf Kamerafehler in einer privaten, isolierten Chrome-Paarprobe grün. Jedes Ergebnis enthielt den tatsächlich ausgelösten Fehler und je einen sichtbaren Hinweis bei Gast und Gastgeber. Teststand `7f773d9`, Raumserver auf Loopback. Diese Gegenprobe ersetzt die Staging-Abnahme mit Mac-App und Safari nicht.
- [Gedrosselter Browser mit nachgewiesenem UDP-Verkehr](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51944923411). Die geformte Warteschlange verarbeitete 39.523 Pakete, davon 385 verworfen. Die Gegenprobe des Live-Stands meldete Signalsprünge und eine fehlende Videomessung.
- [Gerätewechsel im selben Testzimmer](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51944746741). Alle vier Beitritte liefen. Der Lauf blieb rot: WebKit ohne vollständige Empfangsbelege, Safari mit Taktabweichung und Chrome mit kurzzeitig beeinträchtigtem Ton/Bild. iPhone/iPad sind hier WebKit-Profile.
- [Separater 120-s-Safari-Lauf mit drei Chrome-Beitritten](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51943302112).
- [Unvollständige Freigabe mit fehlenden Pflichtteilen](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51943985423). Die Vorprüfung lehnt den unvollständigen Lauf bereits vor Start eines Unterrichtsraums ab.

## Nachprüfung der roten Läufe

- [Safari, 121,5 Sekunden bei 44,1 kHz auf dem Live-Stand](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51945502318). Kein beobachteter Mikrofonverlust. Der größte gemessene RTP-Puffer beim Safari-Gast lag bei 275 ms, am Gegenende bei 423 ms. Der in Safari ausgewählte App-Kontext meldete bereits beim ersten Messpunkt 0 s und blieb dort, während Testkontext und empfangene Testsignale weiterliefen. Dieser App-Uhr-Befund stammt aus der Messauswahl. Der Lauf weist den Unterrichtsfehler nicht nach. Die neue [gezielte Gegenprobe](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51946571228) erzeugt zwei Verluste des Capture-Tracks bei 20 und 40 s. Sie prüft Öffnen eines neuen Aufnahme-Tracks und Rückkehr des Testtons.
- Beim [Gerätewechsel](https://github.com/rafaelbelormusic/8020-connect-windows-test/actions/runs/51944746741) fehlen von beiden WebKit-Profilen eingehende Audiozähler am Host. Die Safari-Spur zeigt die falsche Auswahl des App-Kontexts. Bei Chrome lagen Ersatzsamples zeitweise bei 14 bis 17 Prozent und der gemessene Puffer bei 295 bis 317 ms. Das ist eine beobachtete Beeinträchtigung. Der bisherige gemeinsame Cloud-Runner trennt hierfür Produkt und Runner-Last nicht. Fehlende sichtbare Kameraframes beim zweiten Chrome-Beitritt sind belegt. Der alte Bericht erfasste zu diesem Zeitpunkt nicht die getrennten RTP- und UI-Zähler.
- Bei der reparierten Drosselprobe auf dem A623-Kandidaten lief die Beobachtung über 122 s und 24.818 geformte UDP-Pakete. Beide Teilnehmer hatten Messlücken bis 27 s. Deshalb ist der Lauf für einen Vergleich der Mediengrenzwerte ungeeignet. Die Grenzwerte wurden beibehalten. Die Drosselung der Browser-CPU beginnt nach dem Einlass, damit Navigation und Messlast getrennt sind.

## Native 45-Minuten-Messung

`record-mobile-lesson.mjs` sammelt über lokale Inspector-Verbindungen vier Empfänger-Zeitreihen aus einem Raum. Die native Anwendung, der Service-Build vor und nach dem Lauf, der Paketdigest und die Überlappung beider Anrufe werden überprüft. Die App-Pakete und Inspektoradressen bleiben im privaten Testumfeld. Öffnen und Bedienen der installierten Apps läuft über die an das jeweilige Gerät gebundenen Device-Werkzeuge.

Die private Konfiguration enthält `build`, `hostInspector` und je einen Block `ios` und `android` mit `runtime`, `installedApplicationId`, `build`, `inspector`, `hostPeer`, `guestPeer`, `packageArchive` und `touchReceipt`. `hostPeer` ist beim Gastgeber für jedes Gerät verschieden. Jeder Prüfbrowser bzw. jede Prüfhülle lädt die Messhaken vor dem Verbindungsaufbau. Die Inspector-WebSockets bleiben auf Loopback. Die Konfiguration und die Originalbilder sind keine öffentlichen Artefakte. Der Touch-Beleg verlangt sichtbaren Vollbildwechsel und Rückkehr zum selben App-Dokument. Ein gerenderter Frame aus einem anderen Fenster zählt nicht für den Test.

Im Android-Pilot war die installierte App auf dem Cloud-Emulator im eigenen Testraum. Ein echter Tipp vergrößerte das beim Android-Gast sichtbare Gastgeberbild von 624 auf 1280 Pixel, das Schließen stellte 624 Pixel wieder her. Empfängerbild und App-Dokument blieben aktiv. Das ist der Vollbild-Kurztest. Der gleichzeitige 45-Minuten-Mediennachweis beider Apps steht aus.

Zum Tor gelangen nur die beiden vom Recorder erzeugten Messdateien. Ein Commit mit diesen synthetischen Dateien wird als `mobile_receipt_ref` übergeben. Der wiederverwendbare Workflow `mobile-app-lesson.yml` wertet beide erneut aus, entfernt Zusatzfelder und übergibt die bereinigten Artefakte an `unterricht.yml`. Das Tor bleibt rot, wenn die Geräteaufnahmen oder der Verbindungsnachweis fehlen. Die Native-Paketdateien, Touchbilder und Inspektorkonfiguration bleiben im privaten Testumfeld.

A624 erzeugt den vereinbarten Dateinamen und SHA-512-Nachweis in `download-entries.yml`. Der `build` im Beleg identifiziert den Raumserver. Über `download_package_digest` bindet `unterricht.yml` außerdem das beabsichtigte Installerpaket an Klick, Installation und Beitritt in beiden Browsern. Der bereits öffentliche Installer kann so eine Web-Änderung abnehmen. Ein anderes, neues Paket braucht seinen eigenen Beleg.
