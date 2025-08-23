# Lostopf - Anleitung für eine faire und nachprüfbare Verlosung

## Was ist das Lostopf-System?

Das Lostopf-System führt faire Verlosungen durch, bei denen jeder Teilnehmer je nach seiner Bewertung unterschiedlich viele "Lose" bekommt. Das Besondere: **Jeder kann nachprüfen, dass die Verlosung wirklich fair abgelaufen ist.**

## Wie funktioniert das Bewertungssystem?

Die Teilnehmer werden in verschiedene Gruppen eingeteilt, basierend auf ihrer Punktzahl:

- **VIP (ab 7,0 Punkte)**: Bekommen automatisch einen Platz, ohne Verlosung
- **Haupt-Topf**: Normale Verlosung mit unterschiedlich vielen Losen:
  - 6,5 - 6,9 Punkte = 4 Lose
  - 5,5 - 6,4 Punkte = 3 Lose  
  - 4,0 - 5,4 Punkte = 2 Lose
  - 3,0 - 3,9 Punkte = 1 Los
- **Reserve-Topf (2,1 - 2,9 Punkte)**: 1 Los, kommt nur zum Zug wenn nach der Hauptverlosung noch Plätze frei sind
- **Gesperrt (bis 2,0 Punkte)**: Nehmen nicht an der Verlosung teil

## Schritt-für-Schritt Anleitung

### 1. Teilnehmerliste vorbereiten

**Was brauchen Sie:**
- Eine CSV-Datei (Excel-Format) oder direkte Eingabe
- Format: `Name,Punkte` (z.B. "Anna,6.20")

**So geht's:**
1. Öffnen Sie Excel oder einen Texteditor
2. Erste Zeile (optional): `name,score`
3. Dann pro Zeile: `Teilnehmername,Punktzahl`
4. Speichern als CSV-Datei oder Text kopieren

**Beispiel:**
```
name,score
Anna,6.20
Ben,3.40
Chi,5.80
Dana,2.50
```

### 2. Daten in das System eingeben

1. **CSV hochladen** oder direkt in das Textfeld kopieren
2. **Kapazität festlegen**: Wie viele Plätze gibt es insgesamt?
3. **"Neu berechnen"** klicken - das System erstellt einen eindeutigen "Fingerabdruck" Ihrer Daten

### 3. Zufälligkeit sicherstellen (Commit-Reveal)

**Warum ist das wichtig?** 
Damit niemand behaupten kann, die Verlosung sei manipuliert worden.

**So funktioniert's:**
1. **"Salt erzeugen & Commit berechnen"** klicken
   - Das System erstellt eine zufällige Geheimzahl
   - Nur der "Fingerabdruck" dieser Zahl wird veröffentlicht
2. **Öffentliches R eingeben**: Eine Zahl/Text, die NACH dem Commit festgelegt wird
   - Z.B. Lottozahlen vom Samstag: "1-5-12-23-31-42"
   - Oder eine Nachricht-ID: "TEAMS:MSG:1234567890"
   - **Wichtig**: Mindestens 8 Zeichen lang!

### 4. Verlosung durchführen

1. **"Eingaben fixieren"** klicken - danach sollten Sie nichts mehr ändern
2. **"Ziehung ausführen"** klicken
3. **Bestätigen** Sie, dass Sie die Verlosung wirklich starten wollen

### 5. Ergebnisse verstehen

**Die Tabelle zeigt:**
- **#**: Reihenfolge insgesamt
- **VIP**: Markierung für automatische Plätze (ab 7,0 Punkte)
- **Phase A/B**: A = Hauptverlosung, B = Reserve
- **Name & Score**: Teilnehmer und deren Punktzahl
- **Gewinner**: "ja" = hat einen Platz bekommen

**Reihenfolge:**
1. Zuerst alle VIPs (nach Punktzahl sortiert)
2. Dann Gewinner aus Phase A (Hauptverlosung)
3. Falls noch Plätze frei: Gewinner aus Phase B (Reserve)

## Ergebnisse nachprüfen

### Für Laien: Einfache Überprüfung

1. **"Ergebnis verifizieren"** klicken
   - Das System prüft automatisch die wichtigsten Berechnungen
   - Bei "OK" ist alles korrekt

2. **Plausibilitätsprüfung:**
   - Haben VIPs (≥7,0 Punkte) wirklich die ersten Plätze?
   - Ist die Anzahl Gewinner ≤ Kapazität?
   - Sind alle Namen eindeutig (keine Doppelungen)?

### Für Experten: Vollständige Nachprüfung

1. **CSV-Export herunterladen** - enthält alle Berechnungsdetails
2. **Salt veröffentlichen** nach der Verlosung
3. **Audit JSON export** - maschinell lesbare Daten für externe Prüfung

**Was Experten prüfen können:**
- Hash-Werte der Eingangsdaten
- Zufallszahlen-Erzeugung pro Teilnehmer
- Korrekte Sortierung nach mathematischen Werten
- Unveränderlichkeit durch Commit-Reveal-Verfahren

## Häufige Fragen

**F: Was passiert, wenn zwei Personen denselben Namen haben?**
A: Das System blockiert die Verlosung - alle Namen müssen eindeutig sein.

**F: Kann ich die Verlosung manipulieren?**
A: Nein, durch das Commit-Reveal-Verfahren ist das praktisch unmöglich. Der "Salt" wird vor der Eingabe des öffentlichen R erstellt.

**F: Was ist, wenn jemand an der Fairness zweifelt?**
A: Laden Sie alle Audit-Dateien hoch - jeder kann mit den Hash-Werten und dem veröffentlichten Salt die gesamte Verlosung nachrechnen.

**F: Warum werden Punkte auf 2 Stellen gerundet?**
A: Für einheitliche Berechnungen und bessere Nachprüfbarkeit.

**F: Was bedeutet "Phase A" und "Phase B"?**
A: Phase A = Hauptverlosung (3,0-6,9 Punkte), Phase B = Reserve (2,1-2,9 Punkte, nur bei freien Plätzen)

## Tipps für die Praxis

1. **Vor der Verlosung**: Commit und Hash-Werte öffentlich bekannt geben
2. **Öffentliches R**: Aus einer neutralen, nicht beeinflussbaren Quelle wählen
3. **Nach der Verlosung**: Salt veröffentlichen und Audit-Dateien zur Verfügung stellen
4. **Bei Zweifeln**: "QuickTests" laufen lassen oder externe Experten die Daten prüfen lassen

## Sicherheitshinweise

- **Eingaben nicht mehr ändern** nach dem Fixieren
- **Öffentliches R** erst nach dem Commit festlegen
- **Salt** erst nach der Verlosung veröffentlichen
- **Alle Audit-Dateien** aufbewahren für spätere Nachprüfungen

---

*Das Lostopf-System basiert auf wissenschaftlich bewährten Methoden für faire Verlosungen und kryptographische Sicherheit. Es ist speziell dafür entwickelt, auch für Laien verständlich und nachprüfbar zu sein.*