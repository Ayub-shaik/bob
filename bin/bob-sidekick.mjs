#!/usr/bin/env node
import { runEval } from "../lib/sidekick/eval.mjs";
import { rankSkills } from "../lib/sidekick/retrieve.mjs";

const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d) => { const i = rest.indexOf("--" + n); return i >= 0 ? rest[i + 1] : d; };

if (cmd === "eval") {
  const out = runEval({ engine: flag("engine", "bm25"), minScore: flag("min") === undefined ? undefined : Number(flag("min")), verbose: rest.includes("--verbose") });
  console.log(JSON.stringify(out, null, 1));
} else if (cmd === "rank") {
  const q = rest.filter((a) => !a.startsWith("--")).join(" ");
  console.log(JSON.stringify(rankSkills(q, { cwd: flag("cwd", process.cwd()), top: 5, minScore: Number(flag("min", 0)) }).map((r) => ({ s: r.skill, k: r.kind, score: +r.score.toFixed(2) })), null, 1));
} else {
  console.log("usage: bob-sidekick eval [--engine keyword|bm25] [--min N] [--verbose] | rank <query> [--cwd dir] [--min N]");
}
