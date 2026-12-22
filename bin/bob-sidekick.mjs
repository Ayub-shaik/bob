#!/usr/bin/env node
import { runEval } from "../lib/sidekick/eval.mjs";
import { buildBrief } from "../lib/sidekick/brief.mjs";
import { rankSkills } from "../lib/sidekick/retrieve.mjs";

import { appendFileSync, mkdirSync, readFileSync, writeFileSync, statSync, renameSync, unlinkSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { isMachineMessage } from "../lib/util.mjs";
import { join } from "node:path";
import { homedir } from "node:os";
import { scrub } from "../lib/sidekick/brief.mjs";

const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d) => { const i = rest.indexOf("--" + n); return i >= 0 ? rest[i + 1] : d; };

// Past 5 MB the log is compressed to a timestamped .gz beside it; nothing is discarded.
function rotate(file) {
  try {
    if (statSync(file).size < 5e6) return;
    const old = file.replace(/\.jsonl$/, `-${Date.now()}.jsonl`);
    renameSync(file, old);
    writeFileSync(old + ".gz", gzipSync(readFileSync(old)), { mode: 0o600 });
    unlinkSync(old);
  } catch {}
}

if (cmd === "eval") {
  const out = runEval({ engine: flag("engine", "bm25"), minScore: flag("min") === undefined ? undefined : Number(flag("min")), verbose: rest.includes("--verbose") });
  console.log(JSON.stringify(out, null, 1));
} else if (cmd === "rank") {
  const q = rest.filter((a) => !a.startsWith("--")).join(" ");
  console.log(JSON.stringify(rankSkills(q, { cwd: flag("cwd", process.cwd()), top: 5, minScore: Number(flag("min", 0)) }).map((r) => ({ s: r.skill, k: r.kind, score: +r.score.toFixed(2) })), null, 1));
} else if (cmd === "shadow") {
  // UserPromptSubmit shadow mode: read hook JSON on stdin, log the brief, inject nothing.
  let inp = {};
  try { inp = JSON.parse(readFileSync(0, "utf8")); } catch {}
  const prompt = String(inp.prompt || "");
  if (prompt.trim() && !isMachineMessage(prompt)) {
    const tm = {};
    const cwd = inp.cwd || process.cwd();
    const brief = await buildBrief(prompt, { cwd, timings: tm });
    const dir = join(homedir(), ".bob", "sidekick");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    rotate(join(dir, "shadow.jsonl"));
    appendFileSync(join(dir, "shadow.jsonl"), JSON.stringify({
      ts: new Date().toISOString(), session: inp.session_id || null, cwd, prompt: scrub(prompt).slice(0, 400),
      ms: tm.ms, chars: brief.length, skills: rankSkills(prompt, { cwd, top: 2, minScore: 10 }).map((r) => r.skill), brief: scrub(brief),
    }) + "\n", { mode: 0o600 });
  }
} else if (cmd === "brief") {
  const q = rest.filter((a, i) => !a.startsWith("--") && !rest[i - 1]?.startsWith("--")).join(" ");
  const tm = {};
  const out = await buildBrief(q, { cwd: flag("cwd", process.cwd()), timings: tm });
  console.log(out);
  if (rest.includes("--time")) console.error(`[brief ${tm.ms}ms ${out.length} chars]`);
} else {
  console.log("usage: bob-sidekick brief <prompt> [--cwd dir] [--time] | bob-sidekick eval [--engine keyword|bm25] [--min N] [--verbose] | rank <query> [--cwd dir] [--min N]");
}
