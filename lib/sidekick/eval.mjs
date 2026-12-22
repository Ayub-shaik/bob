import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { rankSkills } from "./retrieve.mjs";
import { routeWithBrain } from "../brain.mjs";
import { homedir } from "node:os";

const DEFAULT_CWD = join(homedir(), "Desktop", "projects", "bstudio");

const here = dirname(fileURLToPath(import.meta.url));

export function loadCases(path = join(here, "..", "..", "registry", "sidekick-eval.jsonl")) {
  return readFileSync(path, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => JSON.parse(l));
}

function pick(engine, task, cwd, minScore) {
  // same project skills for both engines
  if (engine === "keyword") {
    const plan = routeWithBrain(task, { forceKeyword: true, cwd });
    return (plan.invoke?.skills || []).filter((s) => s.combo === "task").map((s) => s.skill);
  }
  return rankSkills(task, { cwd, top: 3, ...(minScore === undefined ? {} : { minScore }) }).map((r) => r.skill);
}

export function runEval({ engine = "bm25", cwd = null, minScore = undefined, verbose = false } = {}) {
  const cases = loadCases();
  let pos = 0, hit1 = 0, hit2 = 0, hit3 = 0, neg = 0, negOk = 0, extra = 0, listed = 0;
  const misses = [];
  for (const c of cases) {
    const got = pick(engine, c.task, c.cwd || cwd || DEFAULT_CWD, minScore);
    const expect = c.expectSkills || [];
    if (!expect.length) {
      neg++;
      if (!got.length) negOk++; else { misses.push({ task: c.task, expect: "(none)", got }); }
      continue;
    }
    pos++;
    const ok = (n) => expect.some((e) => got.slice(0, n).includes(e));
    if (ok(1)) hit1++;
    if (ok(2)) hit2++;
    if (ok(3)) hit3++;
    listed += got.slice(0, 3).length;
    extra += got.slice(0, 3).filter((g) => !expect.includes(g)).length;
    if (!ok(2)) misses.push({ task: c.task, expect, got });
  }
  const r = {
    engine, cases: cases.length, positives: pos, negatives: neg,
    top1: +(hit1 / pos).toFixed(2), top2: +(hit2 / pos).toFixed(2), top3: +(hit3 / pos).toFixed(2),
    negativeClean: neg ? +(negOk / neg).toFixed(2) : null,
    noiseRate: listed ? +(extra / listed).toFixed(2) : 0,
  };
  if (verbose) r.misses = misses;
  return r;
}
