import { loadSkillChunks } from "./sources.mjs";
import { buildBm25, scoreBm25 } from "./bm25.mjs";

let cache = null;

export function getIndex(cwd = process.cwd()) {
  if (cache && cache.cwd === cwd) return cache;
  const chunks = loadSkillChunks(cwd);
  cache = { cwd, chunks, bm25: buildBm25(chunks) };
  return cache;
}

// Skill-level ranking: best chunk per skill, description chunk weighted up.
export function rankSkills(query, { cwd = process.cwd(), top = 5, minScore = 8, relative = 0.65 } = {}) {
  const ix = getIndex(cwd);
  const scores = scoreBm25(ix.bm25, query);
  const best = new Map();
  ix.chunks.forEach((c, i) => {
    const s = scores[i] * (c.section === "description" ? 1.6 : 1);
    const cur = best.get(c.skill);
    if (!cur || s > cur.score) best.set(c.skill, { skill: c.skill, kind: c.kind, file: c.file, score: s, chunk: i });
  });
  const ranked = [...best.values()].sort((a, b) => b.score - a.score);
  if (!ranked.length || ranked[0].score <= minScore) return [];
  const floor = ranked[0].score * relative;
  return ranked.filter((r) => r.score >= Math.max(minScore, floor)).slice(0, top);
}

export function bestChunks(query, skill, { cwd = process.cwd(), n = 2 } = {}) {
  const ix = getIndex(cwd);
  const scores = scoreBm25(ix.bm25, query);
  return ix.chunks
    .map((c, i) => ({ c, s: scores[i] }))
    .filter((x) => x.c.skill === skill && x.c.section !== "description")
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.c);
}
