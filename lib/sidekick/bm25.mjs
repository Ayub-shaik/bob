// Small BM25 over text chunks. No dependencies.
const STOP = new Set("a an and are as at be but by do does for from has have how i if in is it its me my of on or our so that the their then there this to up us was we what when where which who why will with you your can could should would please also just not no yes ok okay go ahead thanks thank good looks look sure fine done now next show me status commit this these those about like get got make made need want let lets".split(" "));

export function stem(w) {
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

export function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

export function buildBm25(docs) {
  const df = new Map();
  const tf = docs.map((d) => {
    const m = new Map();
    for (const t of tokenize(d.text)) m.set(t, (m.get(t) || 0) + 1);
    for (const t of m.keys()) df.set(t, (df.get(t) || 0) + 1);
    return m;
  });
  const len = tf.map((m) => [...m.values()].reduce((a, b) => a + b, 0));
  const avg = len.reduce((a, b) => a + b, 0) / Math.max(1, len.length);
  return { n: docs.length, df: Object.fromEntries(df), tf: tf.map((m) => Object.fromEntries(m)), len, avg };
}

export function scoreBm25(idx, query, { k1 = 1.2, b = 0.75 } = {}) {
  const q = [...new Set(tokenize(query))];
  const out = new Array(idx.n).fill(0);
  for (const t of q) {
    const df = idx.df[t];
    if (!df) continue;
    const idf = Math.log(1 + (idx.n - df + 0.5) / (df + 0.5));
    for (let i = 0; i < idx.n; i++) {
      const f = idx.tf[i][t];
      if (!f) continue;
      out[i] += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * idx.len[i]) / idx.avg));
    }
  }
  return out;
}
