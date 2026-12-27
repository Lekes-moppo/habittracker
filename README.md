# Habit 2027 – Anleitung für Claude-Sessions

Gemütlicher Habittracker (dunkel, verspielt) für Leo. Nachfolger des Zielplaners (`../zielplaner_kopie`, nur noch Archiv/Quelle).
Antworten auf Deutsch, ohne Fachjargon. Nutzung am Android-Handy (installierte Web-App) und am Laptop.
Reines HTML/CSS/JS ohne Build-Schritt, Daten in `localStorage["habit2027.v1"]`, Cloud über Supabase (Tabelle `habit_data`, siehe `supabase.sql`).

## Wo was liegt

| Datei | Inhalt |
|---|---|
| `js/util.js` | DOM-, Text- und Datumshilfen (aus dem Zielplaner) |
| `js/store.js` | **Datenformat** (`db`), `save`, `mutate`, UI-Zustand |
| `js/habits.js` | Rhythmus, Abhaken (`setVal`), Tagesquote (`dayScore`), Serien mit Joker, Rekord, Vorlagen, Emojis |
| `js/ui.js` | Register `actions/forms/views`, Fenster, `ask`, Konfetti, Zurück-Taste, `go(view)` |
| `js/scene.js` | Landschaft oben: Tageszeit, Jahreszeit (Schnee/Blüten/Blätter), Laternen = Gewohnheiten des Tages, Feuerwerk am perfekten Tag |
| `js/views/today.js` | „Heute“: Kacheln, Wochenleiste, Stimmung, Serien, Detailfenster, Mengen-Fenster (Schnellknöpfe). Mengen-Gewohnheiten: `h.count` (nur zählen) bzw. `v.amount` (Tagesziel), `h.step` = Schritt pro Tipp |
| `js/editor.js` | Gewohnheit anlegen/bearbeiten (Rhythmus-Änderung = neue Version ab heute) |
| `js/views/*.js` | Statistik (Jahr in Pixeln), Gewohnheiten, Journal, Training, Einstellungen |
| `js/plan.js` | **Termine & Aufgaben**: Datenmodell, Serien (Regel + `ex` = ausgelassene Tage, „nur dieser“/„alle folgenden“), Fortschritt 0–100 % mit Rest-Frage (`setPct`, `makeRest`), Eingabefenster, Karte auf „Heute“, TD-Liste. Änderungen über `planCommit` (mit „Rückgängig“) + `planPaint` |
| `js/views/calendar.js` | „Kalender“: Monat/Woche, Zeilen- und Spaltenverteilung, Ziehen mit Maus und Finger (`drag`), Seitenbereich am Laptop |
| `js/goals.js` | Ziele: Datenmodell, Status („auf Kurs“, „≈ X pro Tag“), Formular, kompakte Karte auf „Heute“. Arten: aus Gewohnheit (wie oft / Menge, pro Woche/Monat/Jahr), selbst zählen, Wert erreichen (Pace, Gewicht), Etappen (Klausuren) |
| `js/views/goals.js` | Bereich „Ziele“ und Detailansicht (Verlauf, Werte eintragen, Etappen abhaken) |
| `js/goallog.js` | Ziele: Einträge ansehen/ändern/löschen (`goalCommit` mit „Rückgängig“), Art „Selbst einschätzen“ (%), Etappe bearbeiten, „Dafür getan“ (Aufgaben/Termine mit `goalId`, `g.linkHabit`) |
| `js/dayview.js` | Tagesfenster aus der Statistik: vergangene Tage nachtragen |
| `js/timer.js` | Vollbild-Timer für Gewohnheiten mit Dauer (`Habit.timer` in Minuten), Gong, hakt automatisch ab |
| `js/recap.js` | Monatsrückblick als Story (Hinweis auf „Heute“ in den ersten 7 Tagen des Monats) |
| `js/migrate.js` | Übernahme aus dem Zielplaner, Sicherung als Datei |
| `js/cloud.js` | Supabase-Login und Sync |
| `js/training/` | Trainingsplayer aus dem Zielplaner (siehe `../zielplaner_kopie/TRAINING.md`), `tp-bridge.js` neu |

Bei jeder Änderung in `sw.js` die Nummer in `CACHE` erhöhen (neue Dateien auch in `ASSETS`).

## Regeln (so gewünscht)
- Wasser-Karte und Coach-Karte gibt es bewusst nicht. Mini-Version, Wenn-Dann und „Nie zweimal verpassen“ hängen an der Gewohnheit.
- Flexible „X-mal pro Woche“-Gewohnheiten zählen für die Tagesquote nur, wenn sie erledigt sind.
- Kein Garten/Haustier – erstmal schön und clean. „Weniger ist mehr“: neue Funktionen nur, wenn sie wirklich helfen.
- Zurück-Taste: ui.js zuerst, dann Timer/Story/Trainingsplayer mit eigenen Listenern (Reihenfolge der Skripte beachten).

- Handy-Leiste: Heute · Kalender · Ziele · Statistik · Mehr (die ersten vier aus `NAV`, Rest im Fenster „Mehr“). Laptop zeigt alles einzeln.
- Im Kalenderraster erscheinen Gewohnheiten nur als kleiner Ring pro Tag; abhaken in der Tagesliste.
- Während des Ziehens zeichnet `render()` nicht neu (`isDragging`), sonst verliert der Finger das Element.

- TD hat bewusst keinen eigenen Bereich, sondern ist die Box im Kalender (`tdBoxHTML`), am Handy unter Monat bzw. Woche.

## Testen
Testseite im Scratchpad: `index.html` kopieren, Pfade absolut machen, vor `util.js` Testdaten in `localStorage` legen,
Fehler sammeln, mit headless Edge `--dump-dom` / `--screenshot` prüfen (Handy-Breite über `<iframe style="width:400px">`).

**Handy-Simulation:** `tools/phone.mjs` (außerhalb von `app/`, wird nicht hochgeladen) steuert Edge per DevTools wie ein
Android-Handy: Touch, Wischen, Scrollen, Zurück-Taste, Tastatur (`P.keyboard(true)`), `hover:none`.
Aufruf: `node tools/phone.mjs szenario.mjs` – das Szenario exportiert `async P => { await P.open(url); await P.tap(sel); … }`.
Ziehen: `P.drag(x1,y1,x2,y2)` (Finger hält erst gedrückt). `DESK=1` = Laptop mit Maus (`P.click`).
Breite/Höhe über `PW`/`PH` (z. B. 360×760 für schmale Handys). Bilder landen als `p-<name>.png` im Ordner `SP` (Standard: aktueller Ordner).
Wichtige Prüfungen: keine Seite breiter als der Bildschirm (sonst zoomt Android heraus und die Leiste rutscht weg),
Leiste antippbar nach dem Scrollen, Tastatur verdeckt nichts.
