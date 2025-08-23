import React, { useMemo, useState, useRef } from "react";

// ---------------------------------------------
// Lostopf – Auditierbare gewichtete Ziehung mit VIP, Commit–Reveal, 2 Phasen
// ---------------------------------------------

type Bucket = "vip" | "haupt" | "rand" | "sperre";

type ItemForPerm = { name: string; score: number; weight: number };

type PermRec = ItemForPerm & {
  digest: string;         // SHA256(seedPhase|name) – bei VIP "-"
  u_bits_53: string;      // 53-Bit-Integer – bei VIP "-"
  u: number;              // in (0,1) – bei VIP NaN
  k: number;              // -ln(U)/w – bei VIP NaN
  phase?: "A" | "B";      // VIP markieren wir mit phase="A", rank_phase=0
  rank_phase?: number;
  rank_overall?: number;
  is_winner?: boolean;
  vip_status?: boolean;   // NEU: true bei Score >= 7.00
};

type DrawResult = {
  normalizedCSV: string;
  datasetHash: string;
  saltCommit: string;     // SHA256(salt)
  saltHex?: string;       // erst nach Reveal
  publicR: string;
  seedHex: string;        // SHA256(salt|R)
  phaseAOrder: string[];
  phaseBOrder: string[];
  blocked: string[];
  capacity: number;
  records: PermRec[];     // komplette Reihenfolge (VIP → A → B)
  spec: string;
  auditTimestampISO: string;
  auditUserAgent: string;
};

// ---------------- Spec Text ----------------

const specText = `Spezifikation der Ziehung (prüfbar)

1) Eingangsdaten
   - CSV mit Spalten name,score (Trennzeichen , oder ;, Kopfzeile optional)
   - Normalisierung für DATASET_HASH:
     * Trimmen, Namen unverändert (case-sensitiv)
     * Score auf Dezimalpunkt-Notation; Ausgabe mit 2 Nachkommastellen
     * Sortierung: nach Name, dann Score
     * DATASET_HASH = SHA256(\\n-verkettete Zeilen "name,score")

2) Buckets & Gewichte (inklusiv–inklusiv)
   - Score >= 7.0        => Bucket=vip (führt Liste an, keine Verlosung)
   - 6.5 <= Score <= 6.9 => Bucket=haupt, Gewicht=4
   - 5.5 <= Score <= 6.4 => Bucket=haupt, Gewicht=3
   - 4.0 <= Score <= 5.4 => Bucket=haupt, Gewicht=2
   - 3.0 <= Score <= 3.9 => Bucket=haupt, Gewicht=1
   - 2.1 <= Score <= 2.9 => Bucket=rand,  Gewicht=1 (nur Phase B bei Restplätzen)
   - Score <= 2.0        => Bucket=sperre

3) Commit–Reveal
   - Salt wird *nicht im UI-State* gespeichert (nur Ref). Veröffentlicht wird zunächst nur SALT_COMMIT.
   - Seed = SHA256(Salt + '|' + R), R muss eine Mindestlänge erfüllen (hier >= 8).
   - Nach der Ziehung: Salt veröffentlichen (salt.txt), Prüfbarkeit: SHA256(Salt) == SALT_COMMIT

4) Zufallserzeugung pro Person
   - Person-Hash: D_i = SHA256( SeedPhase + '|' + name )
   - U_i aus 53 Bits des Digests → (0,1)
   - k_i = -ln(U_i) / Gewicht_i
   - Sortierung nach k_i (Tie-Break: Name)

5) Validierungen & Sicherheit
   - Duplikate bei Namen werden blockiert
   - Bestätigungen vor Fixieren / Reveal / Ziehung
   - Self-Verify prüft Hashes & Reihenfolgen
   - PUBLIC_R Mindestlänge wird geprüft
`;

// ---------------------------------------------
// React App
// ---------------------------------------------

export default function App() {
  const [rawText, setRawText] = useState(
    "name,score\nAnna,6.20\nBen,3.40\nChi,5.80\nDana,2.50\nEli,1.90\nFay,4.20\nGus,7.00\n"
  );
  const [capacity, setCapacity] = useState(4);

  // Salt nur in-memory (nicht im State)
  const saltRef = useRef<string>("");
  const [saltCommit, setSaltCommit] = useState("");
  const [publicR, setPublicR] = useState("");
  const [datasetHash, setDatasetHash] = useState("");
  const [seedHex, setSeedHex] = useState("");
  const [locked, setLocked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [saltOnceRevealed, setSaltOnceRevealed] = useState<string | null>(null);
  const [results, setResults] = useState<DrawResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ---- Utils ----
  async function sha256Hex(str: string) {
    const data = new TextEncoder().encode(str);
    const hash = await crypto.subtle.digest("SHA-256", data);
    return bufToHex(hash);
  }
  function bufToHex(buf: ArrayBuffer) {
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  function hexToBytes(hex: string) {
    if (hex.length % 2 !== 0) throw new Error("Ungültiges Hex");
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function detectDelimiter(line: string): "," | ";" {
    const c1 = (line.match(/,/g) || []).length;
    const c2 = (line.match(/;/g) || []).length;
    return c2 > c1 ? ";" : ",";
  }
  function parseCSV(text: string): Array<{ name: string; score: number }> {
    const lines = text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return [];
    let start = 0;
    let delim = detectDelimiter(lines[0]);
    if (/name/i.test(lines[0]) && /score/i.test(lines[0])) start = 1;
    const rows: Array<{ name: string; score: number }> = [];
    for (let i = start; i < lines.length; i++) {
      const parts = splitCSVLine(lines[i], delim);
      if (parts.length < 2) continue;
      const name = parts[0].trim();
      const sNum = parseFloat(parts[1].replace(",", "."));
      if (!name) continue;
      if (!isFinite(sNum)) throw new Error(`Ungültiger Score in Zeile ${i + 1}`);
      const s = Math.round(sNum * 100) / 100; // 2 Nachkommastellen
      rows.push({ name, score: s });
    }
    return rows;
  }
  function splitCSVLine(line: string, delim: "," | ";") {
    const out: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQ = !inQ;
      } else if (ch === delim && !inQ) {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
    out.push(cur);
    return out;
  }

  function normalizeForHash(rows: Array<{ name: string; score: number }>) {
    const sorted = [...rows].sort((a, b) =>
      a.name === b.name ? a.score - b.score : a.name.localeCompare(b.name)
    );
    const lines = sorted.map((r) => `${r.name},${Number(r.score).toFixed(2)}`);
    return lines.join("\n");
  }

  function scoreToBucketWeight(score: number): { bucket: Bucket; weight: number } {
    const s = score;
    if (s >= 7.0) return { bucket: "vip", weight: 0 };
    if (s >= 6.5 && s <= 6.9) return { bucket: "haupt", weight: 4 };
    if (s >= 5.5 && s <= 6.4) return { bucket: "haupt", weight: 3 };
    if (s >= 4.0 && s <= 5.4) return { bucket: "haupt", weight: 2 };
    if (s >= 3.0 && s <= 3.9) return { bucket: "haupt", weight: 1 };
    if (s >= 2.1 && s <= 2.9) return { bucket: "rand", weight: 1 };
    return { bucket: "sperre", weight: 0 };
  }

  async function computeDatasetHash(rows: Array<{ name: string; score: number }>) {
    const normalized = normalizeForHash(rows);
    const h = await sha256Hex(normalized);
    setDatasetHash(h);
    return { normalized, hash: h };
  }

  function extractUFromDigest53Bits(digestHex: string) {
    const bytes = hexToBytes(digestHex);
    if (bytes.length < 8) throw new Error("Digest zu kurz");
    const b0 = bytes[0], b1 = bytes[1], b2 = bytes[2], b3 = bytes[3], b4 = bytes[4], b5 = bytes[5], b6 = bytes[6], b7 = bytes[7];
    const hi32 = (b0 << 24) | (b1 << 16) | (b2 << 8) | b3;
    const mid32 = (b4 << 24) | (b5 << 16) | (b6 << 8) | b7;
    const hi = BigInt(hi32 >>> 0);
    const mid = BigInt(mid32 >>> 0);
    const top53 = (hi << 21n) | (mid >> 11n);
    const denom = 2 ** 53 + 2;
    const u = (Number(top53) + 1) / denom; // (0,1)
    return { u, u_bits_53: top53.toString() };
  }

  async function weightedPermutation(items: ItemForPerm[], seedForPhase: string) {
    const recs: Array<PermRec> = [];
    for (const item of items) {
      const digest = await sha256Hex(`${seedForPhase}|${item.name}`);
      const { u, u_bits_53 } = extractUFromDigest53Bits(digest);
      const k = -Math.log(u) / item.weight;
      recs.push({ ...item, digest, u, u_bits_53, k });
    }
    recs.sort((a, b) => (a.k === b.k ? a.name.localeCompare(b.name) : a.k - b.k));
    return recs;
  }

  // ---------------- Ziehung ----------------

  async function drawNow() {
    try {
      setError(null);
      if (!locked) throw new Error("Bitte zuerst Eingaben fixieren (Dataset-Hash & Commit)");
      const MIN_R_LEN = 8;
      if (!publicR || publicR.length < MIN_R_LEN)
        throw new Error(`Bitte öffentliches R (Randomness) angeben (mind. ${MIN_R_LEN} Zeichen)`);
      if (!saltCommit) throw new Error("Salt-Commit fehlt – bitte neu fixieren");
      if (!saltRef.current) throw new Error("Salt ist noch nicht erzeugt (Commit)");
      if (!window.confirm("Ziehung jetzt wirklich ausführen? Dieser Lauf wird mit dem aktuellen Seed reproduzierbar."))
        return;

      const rows = parseCSV(rawText);
      // Duplikate prüfen
      const names = new Set<string>();
      for (const r of rows) {
        if (names.has(r.name))
          throw new Error(`Doppelter Name gefunden: ${r.name} – bitte eindeutige IDs verwenden.`);
        names.add(r.name);
      }

      const { normalized, hash } = await computeDatasetHash(rows);
      const seed = await sha256Hex(`${saltRef.current}|${publicR}`);
      setSeedHex(seed);

      // Buckets (inkl. VIP)
      const vip: ItemForPerm[] = [];
      const haupt: ItemForPerm[] = [];
      const rand: ItemForPerm[] = [];
      const gesperrt: string[] = [];
      for (const r of rows) {
        const { bucket, weight } = scoreToBucketWeight(r.score);
        if (bucket === "vip") vip.push({ name: r.name, score: r.score, weight: 0 });
        else if (bucket === "haupt") haupt.push({ name: r.name, score: r.score, weight });
        else if (bucket === "rand") rand.push({ name: r.name, score: r.score, weight });
        else gesperrt.push(r.name);
      }

      // VIP-Reihenfolge: Score↓, dann Name↑
      vip.sort((a, b) => (b.score === a.score ? a.name.localeCompare(b.name) : b.score - a.score));

      // Phase A/B
      const permA = await weightedPermutation(haupt, seed + "|A");
      const permB = rand.length > 0 ? await weightedPermutation(rand, seed + "|B") : [];

      // Kapazität: VIP zuerst
      const winnersVIP = vip.slice(0, Math.max(0, capacity));
      const capAfterVIP = Math.max(0, capacity - winnersVIP.length);
      const winnersA = permA.slice(0, Math.max(0, capAfterVIP));
      const rest = Math.max(0, capAfterVIP - winnersA.length);
      const winnersB = rest > 0 ? permB.slice(0, rest) : [];

      // Gesamtreihenfolge
      const vipRecs: PermRec[] = vip.map((x) => ({
        ...x,
        digest: "-",
        u_bits_53: "-",
        u: NaN,
        k: NaN,
        phase: "A",
        rank_phase: 0,
        vip_status: true,
      }));
      const combined: PermRec[] = [
        ...vipRecs,
        ...permA.map((x, i) => ({ ...x, phase: "A" as const, rank_phase: i + 1, vip_status: false })),
        ...permB.map((x, i) => ({ ...x, phase: "B" as const, rank_phase: i + 1, vip_status: false })),
      ];
      combined.forEach((r, i) => (r.rank_overall = i + 1));
      const winnerNames = new Set([
        ...winnersVIP.map((x) => x.name),
        ...winnersA.map((x) => x.name),
        ...winnersB.map((x) => x.name),
      ]);
      combined.forEach((r) => (r.is_winner = winnerNames.has(r.name)));

      const result: DrawResult = {
        normalizedCSV: normalized,
        datasetHash: hash,
        saltCommit: saltCommit,
        saltHex: revealed ? saltRef.current : undefined,
        publicR,
        seedHex: seed,
        phaseAOrder: permA.map((x) => x.name),
        phaseBOrder: permB.map((x) => x.name),
        blocked: gesperrt,
        capacity,
        records: combined,
        spec: specText,
        auditTimestampISO: new Date().toISOString(),
        auditUserAgent: navigator.userAgent,
      };
      setResults(result);
    } catch (e: any) {
      setError(e?.message || String(e));
    }
  }

  // ---------------- Datei / Hash / Commit–Reveal ----------------

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const txt = await f.text();
    setRawText(txt);
  }

  async function handleCommitSalt() {
    if (saltRef.current) {
      const ok = window.confirm("Neuen Salt erzeugen? Der bisherige Commit würde dadurch ungültig.");
      if (!ok) return;
    }
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
    saltRef.current = hex;
    const commit = await sha256Hex(hex);
    setSaltCommit(commit);
    setRevealed(false);
    setSaltOnceRevealed(null);
  }

  async function handleRevealSalt() {
    if (!saltRef.current) return;
    if (!window.confirm("Salt jetzt veröffentlichen? Danach ist er für alle sichtbar.")) return;
    setRevealed(true);
    setSaltOnceRevealed(saltRef.current);
    const blob = new Blob([saltRef.current], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, "salt.txt");
  }

  async function handleLock() {
    try {
      const rows = parseCSV(rawText);
      if (rows.length === 0) throw new Error("Keine Teilnehmer gefunden");
      // Duplikate
      const seen = new Set<string>();
      for (const r of rows) {
        if (seen.has(r.name)) throw new Error(`Doppelter Name gefunden: ${r.name} – bitte eindeutige IDs nutzen.`);
        seen.add(r.name);
      }
      await computeDatasetHash(rows);
      if (!saltRef.current || !saltCommit) await handleCommitSalt();
      const MIN_R_LEN = 8;
      if (!publicR || publicR.length < MIN_R_LEN) throw new Error(`Bitte PUBLIC_R angeben (mind. ${MIN_R_LEN} Zeichen)`);
      if (!window.confirm("Eingaben fixieren? Danach sollten Teilnehmerdaten nicht mehr verändert werden.")) return;
      setLocked(true);
    } catch (e: any) {
      setError(e?.message || String(e));
    }
  }

  // ---------------- Exporte ----------------

  function downloadCSV() {
    if (!results) return;
    const header = [
      "rank_overall",
      "vip_status", // NEU – "VIP" oder leer
      "phase",
      "rank_phase",
      "name",
      "score",
      "bucket",
      "gewicht",
      "u_bits_53",
      "u",
      "k",
      "is_winner",
    ];
    const lines = [
      `# AUDIT_TIMESTAMP=${results.auditTimestampISO}`,
      `# AUDIT_USER_AGENT=${results.auditUserAgent}`,
      header.join(";")
    ];
    for (const r of results.records) {
      const bw = scoreToBucketWeight(r.score);
      lines.push([
        r.rank_overall,
        r.vip_status ? "VIP" : "",
        r.phase,
        r.rank_phase,
        r.name,
        Number(r.score).toFixed(2),
        bw.bucket,
        bw.weight,
        r.u_bits_53,
        isNaN(r.u) ? "" : r.u.toFixed(12),
        isNaN(r.k) ? "" : r.k.toFixed(12),
        r.is_winner ? "ja" : "nein",
      ].join(";"));
    }
    const pre = [
      `# DATASET_HASH=${results.datasetHash}`,
      `# SALT_COMMIT=${results.saltCommit}`,
      `# PUBLIC_R=${results.publicR}`,
      `# SEED=${results.seedHex}`,
      `# SALT=${results.saltHex ?? "(wird nach Reveal veröffentlicht)"}`,
      `# CAPACITY=${results.capacity}`,
    ].join("\n");
    const blob = new Blob([pre + "\n" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `lostopf_ergebnis.csv`);
  }

  function downloadJSON() {
    if (!results) return;
    // records enthalten vip_status:true/false pro Zeile
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `lostopf_audit.json`);
  }

  function triggerDownload(url: string, filename: string) {
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  // ---------------- Self-Verify & QuickTests ----------------

  async function selfVerify() {
    if (!results) return alert("Kein Ergebnis vorhanden");
    try {
      const reHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(results.normalizedCSV));
      const reHashHex = Array.from(new Uint8Array(reHash)).map(b=>b.toString(16).padStart(2,'0')).join('');
      if (reHashHex !== results.datasetHash) throw new Error("Dataset-Hash stimmt nicht überein");

      if (results.saltHex) {
        const seed2 = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${results.saltHex}|${results.publicR}`));
        const seed2Hex = Array.from(new Uint8Array(seed2)).map(b=>b.toString(16).padStart(2,'0')).join('');
        if (seed2Hex !== results.seedHex) throw new Error("Seed-Derivation (Salt|R) stimmt nicht überein");
      }

      const phaseARe = results.records.filter(r=>r.phase==='A' && !r.vip_status).map(r=>r.name);
      const phaseBRe = results.records.filter(r=>r.phase==='B').map(r=>r.name);
      if (JSON.stringify(phaseARe) !== JSON.stringify(results.phaseAOrder)) throw new Error("Phase-A-Reihenfolge weicht ab");
      if (JSON.stringify(phaseBRe) !== JSON.stringify(results.phaseBOrder)) throw new Error("Phase-B-Reihenfolge weicht ab");

      alert("Self-Verify: OK – Hashes & Reihenfolgen konsistent.");
    } catch (e:any) {
      alert("Self-Verify fehlgeschlagen: " + (e?.message || String(e)));
    }
  }

  function runQuickTests() {
    const cases: Array<{score:number; exp: Bucket; expW:number}> = [
      // VIP
      {score:7.0, exp:"vip",   expW:0}, {score:8.25, exp:"vip",   expW:0},
      // Haupt
      {score:6.5, exp:"haupt", expW:4}, {score:6.9, exp:"haupt", expW:4},
      {score:5.5, exp:"haupt", expW:3}, {score:6.4, exp:"haupt", expW:3},
      {score:4.0, exp:"haupt", expW:2}, {score:5.4, exp:"haupt", expW:2},
      {score:3.0, exp:"haupt", expW:1}, {score:3.9, exp:"haupt", expW:1},
      // Rand
      {score:2.1, exp:"rand",  expW:1}, {score:2.9, exp:"rand",  expW:1},
      // Sperre
      {score:2.0, exp:"sperre",expW:0},
    ];
    const errs:string[] = [];
    for (const c of cases){
      const r = scoreToBucketWeight(c.score);
      if (r.bucket!==c.exp || r.weight!==c.expW){ errs.push(`Score ${c.score}: got ${r.bucket}/${r.weight}, expected ${c.exp}/${c.expW}`); }
    }
    // Duplikat-Test (nur Logik)
    const dups = [{name:"X",score:3.5},{name:"X",score:5.5}];
    const seen = new Set<string>();
    let dupErr = false;
    for(const r of dups){ if(seen.has(r.name)){ dupErr = true; break;} seen.add(r.name); }
    if (!dupErr) errs.push("Duplikat-Erkennung schlug fehl (Test)");

    // PUBLIC_R Mindestlänge
    const MIN_R_LEN = 8; if ("R7".length >= MIN_R_LEN) errs.push("PUBLIC_R Length-Test fehlerhaft");

    if (errs.length===0) alert("QuickTests: OK"); else alert("QuickTests: Fehler\n"+errs.join("\n"));
  }

  // ---------------- Render ----------------

  const parsedPreview = useMemo(() => {
    try {
      const r = parseCSV(rawText);
      return { ok: true, rows: r } as any;
    } catch (e: any) {
      return { ok: false, err: e.message };
    }
  }, [rawText]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800" onKeyDown={(e)=>{ if(e.key==='Escape'){ setError(null);} }}>
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Lostopf · gewichtete Ziehung (auditierbar)</h1>
          <div className="text-sm text-slate-500">VIP · Efraimidis–Spirakis · Commit–Reveal · 2 Phasen</div>
        </header>

        <section className="grid md-grid-cols-2 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl shadow p-4 space-y-3">
            <h2 className="font-semibold">1) Teilnehmer (CSV)</h2>
            <p className="text-sm text-slate-600">Format: <code>name,score</code> oder <code>name;score</code>. Kopfzeile ok. Scores werden auf <b>2 Nachkommastellen</b> gerundet.</p>
            <textarea value={rawText} onChange={(e) => setRawText(e.target.value)} className="w-full h-60 p-3 border rounded-xl font-mono text-sm" />
            <div className="flex items-center gap-3">
              <input type="file" accept=".csv,text/csv" onChange={handleFile} className="text-sm" />
              <button onClick={async()=>{ setLocked(false); setResults(null); const rows = parseCSV(rawText); await computeDatasetHash(rows); }} className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-sm">Neu berechnen (Hash)</button>
            </div>
            <div className="text-xs text-slate-500">Dataset-Hash: <code className="break-all">{datasetHash || "(noch nicht berechnet)"}</code></div>
            {parsedPreview.ok ? (
              <div className="text-sm text-slate-600">Vorschau: {parsedPreview.rows.length} Zeilen</div>
            ) : (
              <div className="text-sm text-red-600">Fehler beim Einlesen: {parsedPreview.err}</div>
            )}
          </div>

          <div className="bg-white rounded-2xl shadow p-4 space-y-3">
            <h2 className="font-semibold">2) Regeln & Kapazität</h2>
            <ul className="text-sm text-slate-700 list-disc pl-5">
              <li>≥ 7,00 → <b>VIP</b> (führt Liste an, keine Verlosung)</li>
              <li>6,5–6,9 → 4 Lose (Haupt)</li>
              <li>5,5–6,4 → 3 Lose (Haupt)</li>
              <li>4,0–5,4 → 2 Lose (Haupt)</li>
              <li>3,0–3,9 → 1 Los (Haupt)</li>
              <li>2,1–2,9 → 1 Los (Rand, nur bei Restplätzen)</li>
              <li>≤ 2,0 → Sperre</li>
            </ul>
            <label className="text-sm">Kapazität (Plätze):</label>
            <input type="number" value={capacity} onChange={(e)=>setCapacity(parseInt(e.target.value||"0"))} className="border rounded-lg p-2 w-32" min={0} />
          </div>
        </section>

        <section className="grid md-grid-cols-2 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl shadow p-4 space-y-3">
            <h2 className="font-semibold">3) Commit–Reveal</h2>
            <p className="text-sm text-slate-600">Seed = SHA256(<i>Salt</i> + '|' + <i>R</i>). <b>R muss mind. 8 Zeichen lang sein</b> (z. B. Nachricht-ID, Lottozahl, Blockhash …).</p>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={handleCommitSalt} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm">Salt erzeugen & Commit berechnen</button>
              <button onClick={handleRevealSalt} disabled={!saltCommit} className="px-3 py-1.5 rounded-lg bg-indigo-600 disabled:bg-indigo-300 text-white text-sm">Salt veröffentlichen (Reveal)</button>
            </div>
            <div className="text-xs text-slate-500">Salt-Commit: <code className="break-all">{saltCommit || "(noch nicht erzeugt)"}</code></div>
            <div className="text-xs text-slate-500">Salt (nach Reveal): <code className="break-all">{saltOnceRevealed ?? "(noch nicht veröffentlicht)"}</code></div>
            <label className="text-sm block">Öffentliches R (Randomness):</label>
            <input value={publicR} onChange={(e)=>setPublicR(e.target.value)} placeholder="z.B. TEAMS:MSG:1234567890 oder Lotto 6aus49: 1-2-3-4-5-6" className="border rounded-lg p-2 w-full" />
          </div>

          <div className="bg-white rounded-2xl shadow p-4 space-y-3">
            <h2 className="font-semibold">4) Ziehung</h2>
            <div className="flex items-center gap-2">
              <button onClick={handleLock} className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-sm">Eingaben fixieren</button>
              <button onClick={drawNow} disabled={!locked} className="px-3 py-1.5 rounded-lg bg-blue-600 disabled:bg-blue-300 text-white text-sm">Ziehung ausführen</button>
              <button onClick={selfVerify} disabled={!results} className="px-3 py-1.5 rounded-lg bg-amber-600 disabled:bg-amber-300 text-white text-sm">Ergebnis verifizieren</button>
              <button onClick={runQuickTests} className="px-3 py-1.5 rounded-lg bg-slate-500 text-white text-sm">QuickTests</button>
            </div>
            <div className="text-xs text-slate-500">Seed: <code className="break-all">{seedHex || "(noch nicht berechnet)"}</code></div>
            {error && <div className="text-sm text-red-600">{error}</div>}
          </div>
        </section>

        <section className="bg-white rounded-2xl shadow p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">5) Ergebnis & Audit</h2>
            <div className="flex items-center gap-2">
              <button onClick={downloadCSV} disabled={!results} className="px-3 py-1.5 rounded-lg bg-slate-700 disabled:bg-slate-300 text-white text-sm">CSV export</button>
              <button onClick={downloadJSON} disabled={!results} className="px-3 py-1.5 rounded-lg bg-slate-700 disabled:bg-slate-300 text-white text-sm">Audit JSON export</button>
            </div>
          </div>

          {!results ? (
            <p className="text-sm text-slate-600 mt-2">Noch keine Ziehung.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <div className="text-xs text-slate-500 space-y-1 mb-3">
                <div>Dataset-Hash: <code className="break-all">{results.datasetHash}</code></div>
                <div>Salt-Commit: <code className="break-all">{results.saltCommit}</code></div>
                <div>Salt (veröffentlicht): <code className="break-all">{results.saltHex ?? "(noch nicht veröffentlicht)"}</code></div>
                <div>Öffentliches R: <code className="break-all">{results.publicR}</code></div>
                <div>Seed: <code className="break-all">{results.seedHex}</code></div>
                <div>Audit: <code className="break-all">{results.auditTimestampISO}</code> · <code className="break-all">{results.auditUserAgent}</code></div>
              </div>
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left bg-slate-100">
                    <th className="p-2">#</th>
                    <th className="p-2">VIP</th>
                    <th className="p-2">Phase</th>
                    <th className="p-2"># Phase</th>
                    <th className="p-2">Name</th>
                    <th className="p-2">Score (2-stellig)</th>
                    <th className="p-2">Bucket</th>
                    <th className="p-2">Gewicht</th>
                    <th className="p-2">u_bits_53</th>
                    <th className="p-2">u</th>
                    <th className="p-2">k</th>
                    <th className="p-2">Gewinner?</th>
                  </tr>
                </thead>
                <tbody>
                  {results.records.map((r) => {
                    const bw = scoreToBucketWeight(r.score);
                    return (
                      <tr key={`${r.phase}-${r.name}`} className={r.vip_status ? "bg-yellow-50" : "odd:bg-white even:bg-slate-50"}>
                        <td className="p-2">{r.rank_overall}</td>
                        <td className="p-2">{r.vip_status && <span className="text-xs bg-yellow-200 px-1 rounded">VIP</span>}</td>
                        <td className="p-2">{r.phase}</td>
                        <td className="p-2">{r.rank_phase}</td>
                        <td className="p-2 font-medium">{r.name}</td>
                        <td className="p-2">{Number(r.score).toFixed(2)}</td>
                        <td className="p-2">{bw.bucket}</td>
                        <td className="p-2">{bw.weight}</td>
                        <td className="p-2 font-mono text-[11px]">{r.u_bits_53}</td>
                        <td className="p-2 font-mono text-[11px]">{isNaN(r.u) ? "" : r.u.toFixed(12)}</td>
                        <td className="p-2 font-mono text-[11px]">{isNaN(r.k) ? "" : r.k.toFixed(12)}</td>
                        <td className="p-2">{r.is_winner ? "ja" : "nein"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold">Spezifikation (für Audits)</summary>
            <pre className="text-xs bg-slate-100 p-3 rounded-xl whitespace-pre-wrap">{specText}</pre>
          </details>
        </section>

        <footer className="text-xs text-slate-500 py-6">
          © {new Date().getFullYear()} · Lostopf (auditierbar). Hinweis: Für echte Commit–Reveal-Sicherheit R aus externer, nicht beeinflussbarer Quelle nutzen.
        </footer>
      </div>
    </div>
  );
}