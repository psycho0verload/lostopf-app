# Lostopf App

Eine produktionsreife, auditierbare gewichtete Verlosungsanwendung mit kryptographischem Commit-Reveal-Verfahren, VIP-Priorisierung und vollständiger Nachprüfbarkeit.

## 🎯 Überblick

Das Lostopf-System führt faire, nachprüfbare Verlosungen durch, bei denen Teilnehmer basierend auf ihrer Bewertung unterschiedlich viele "Lose" erhalten. Das System implementiert moderne kryptographische Verfahren für maximale Transparenz und Auditierbarkeit.

## ✨ Features

- **Gewichtete Verlosung**: Teilnehmer erhalten basierend auf ihrer Punktzahl unterschiedlich viele Lose
- **VIP-System**: Teilnehmer ab 7,0 Punkten erhalten automatisch einen Platz
- **Commit-Reveal-Verfahren**: Kryptographische Sicherheit gegen Manipulation
- **2-Phasen-Ziehung**: Haupt- und Reserve-Pool für optimale Platzverteilung
- **SHA-256 Hashing**: Sichere Zufallsgenerierung und Verifizierung
- **53-Bit IEEE754-sichere Zufallszahlen**: Mathematisch korrekte Verteilung
- **Vollständige Audit-Spur**: Exportierbar als CSV und JSON
- **Selbst-Verifikation**: Integrierte Überprüfung der Berechnungen
- **Responsive Design**: Funktioniert auf Desktop und Mobile

## 📊 Bewertungssystem

| Punktzahl | Kategorie | Lose | Beschreibung |
|-----------|-----------|------|--------------|
| ≥ 7,0 | **VIP** | - | Automatischer Platz, keine Verlosung |
| 6,5 - 6,9 | Haupt-Pool | 4 | Hauptverlosung |
| 5,5 - 6,4 | Haupt-Pool | 3 | Hauptverlosung |
| 4,0 - 5,4 | Haupt-Pool | 2 | Hauptverlosung |
| 3,0 - 3,9 | Haupt-Pool | 1 | Hauptverlosung |
| 2,1 - 2,9 | Reserve-Pool | 1 | Nur bei freien Plätzen |
| ≤ 2,0 | Gesperrt | - | Keine Teilnahme |

## 🚀 Installation & Start

### Voraussetzungen

- Node.js (≥ 18.0.0)
- npm oder yarn

### Setup

```bash
# Repository klonen
git clone <repository-url>
cd lostopf-app

# Abhängigkeiten installieren
npm install

# Entwicklungsserver starten
npm run dev

# Für Produktion bauen
npm run build

# Produktions-Preview
npm run preview
```

## 🔧 Technische Details

### Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS 4
- **Build Tool**: Vite 7
- **Kryptographie**: Web Crypto API (SHA-256)
- **Zufallsalgorithmus**: Efremidis-Spirakis (exponential racing)

### Kryptographische Sicherheit

1. **Salt-Generierung**: 256-Bit kryptographisch sicherer Zufallswert
2. **Commit-Phase**: `SALT_COMMIT = SHA256(Salt)`
3. **Seed-Ableitung**: `SEED = SHA256(Salt + '|' + PublicR)`
4. **Per-Person Randomness**: `SHA256(SEED + phase + '|' + name)`
5. **53-Bit Extraktion**: IEEE754-sichere Zufallszahlen aus Hash-Digest

### Verifikation

Das System bietet mehrere Verifikationsebenen:

- **Self-Verify**: Automatische Überprüfung aller Hash-Werte und Berechnungen
- **QuickTests**: Validierung der Bewertungslogik und Duplikatserkennung
- **CSV-Export**: Vollständige Audit-Spur mit allen Zwischenschritten
- **JSON-Export**: Maschinenlesbare Audit-Daten für externe Tools

## 📋 Verwendung

### 1. Teilnehmerdaten eingeben

Unterstützte Formate:
- CSV-Upload (Datei)
- Direkteingabe im Textfeld
- Trennzeichen: `,` oder `;`
- Kopfzeile optional

Beispiel:
```csv
name,score
Anna,6.20
Ben,3.40
Chi,5.80
Dana,2.50
```

### 2. Commit-Reveal durchführen

1. **Salt erzeugen**: Generiert kryptographisch sicheren Zufallswert
2. **Öffentliches R eingeben**: Externe Zufallsquelle (≥8 Zeichen)
   - Beispiele: Lottozahlen, Nachrichten-IDs, Blockchain-Hashes
3. **Eingaben fixieren**: Sperrt Daten für Manipulation

### 3. Ziehung ausführen

1. **Ziehung starten**: Berechnet gewichtete Verlosung
2. **Ergebnis prüfen**: Automatische Verifikation
3. **Daten exportieren**: CSV/JSON für externe Audits

### 4. Nachprüfung

- **Salt veröffentlichen**: Nach der Ziehung für volle Transparenz
- **Audit-Dateien teilen**: Ermöglicht externe Verifikation
- **Self-Verify ausführen**: Überprüft alle Berechnungen

## 🔒 Sicherheitsfeatures

- **Duplikatschutz**: Verhindert mehrfache Teilnahme
- **Eingabe-Validierung**: Prüft Datenintegrität
- **Commit-Reveal**: Unmöglichkeit der nachträglichen Manipulation
- **Kryptographische Hashes**: SHA-256 für alle kritischen Berechnungen
- **Deterministische Reproduzierbarkeit**: Identische Ergebnisse bei gleichem Seed

## 📁 Projektstruktur

```
lostopf-app/
├── src/
│   ├── App.tsx          # Hauptkomponente
│   ├── main.tsx         # React-Einstiegspunkt
│   └── index.css        # Tailwind-Styles
├── docu/
│   └── anleitung.md     # Detaillierte Anleitung
├── public/              # Statische Assets
├── dist/               # Build-Ausgabe
└── package.json        # Dependencies & Scripts
```

## 🛠️ Konfiguration

### Umgebungsvariablen

```bash
# Optional: Basis-Pfad für Subpfad-Hosting
BASE_PATH=/lostopf
```

### Vite-Konfiguration

Die App nutzt Vite mit React-Plugin und optimierten Build-Einstellungen für Produktion.

## 📋 API & Exports

### CSV-Export Felder

```csv
rank_overall;vip_status;phase;rank_phase;name;score;bucket;gewicht;u_bits_53;u;k;is_winner
```

### JSON-Export Struktur

```json
{
  "normalizedCSV": "...",
  "datasetHash": "sha256-hash",
  "saltCommit": "sha256-hash", 
  "saltHex": "32-byte-hex",
  "publicR": "external-randomness",
  "seedHex": "sha256-hash",
  "capacity": 10,
  "records": [...],
  "spec": "...",
  "auditTimestampISO": "2025-01-xx...",
  "auditUserAgent": "..."
}
```

## 🧪 Testing

```bash
# QuickTests in der App ausführen
# Testet: Bewertungslogik, Duplikaterkennung, R-Längenvalidierung

# Manuelle Tests
npm run dev
# Öffne Browser → QuickTests Button
```

## 📊 Mathematische Grundlagen

Das System implementiert den **Efremidis-Spirakis-Algorithmus** für gewichtete Zufallsstichproben:

1. Für jeden Teilnehmer: `U ~ Uniform(0,1)`
2. Berechne: `K = -ln(U) / weight`
3. Sortiere nach `K` (kleinster zuerst)

Dies garantiert mathematisch korrekte gewichtete Verteilung.

## 🤝 Lizenz

GNU General Public License v3.0 - siehe [LICENSE](LICENSE) Datei.

## 📞 Support

Für Fragen zur Verwendung siehe [`docu/anleitung.md`](docu/anleitung.md) - detaillierte Schritt-für-Schritt-Anleitung.

---

**Hinweis**: Für produktive Nutzung sollte das öffentliche R aus einer externen, nicht beeinflussbaren Quelle stammen (z.B. Lottozahlen, Blockchain-Hashes) um maximale Sicherheit zu gewährleisten.