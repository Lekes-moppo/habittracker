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
| `js/views/today.js` | „Heute“: Kacheln, Wochenleiste, Stimmung, Serien, Detailfenster |
| `js/editor.js` | Gewohnheit anlegen/bearbeiten (Rhythmus-Änderung = neue Version ab heute) |
| `js/views/*.js` | Statistik (Jahr in Pixeln), Gewohnheiten, Journal, Training, Einstellungen |
| `js/goals.js` | Ziele fürs Jahr (aus Gewohnheit zählen, Mengen summieren oder selbst +1), „auf Kurs“-Strich |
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

## Testen
Testseite im Scratchpad: `index.html` kopieren, Pfade absolut machen, vor `util.js` Testdaten in `localStorage` legen,
Fehler sammeln, mit headless Edge `--dump-dom` / `--screenshot` prüfen (Handy-Breite über `<iframe style="width:400px">`).
