#!/usr/bin/env node
// Routing battery: recipe accuracy, task-skill hit/noise, and plan size. Keyword router only (no Needle).
import { readFileSync } from "node:fs";
import { route } from "../lib/core.mjs";

const cases = readFileSync(new URL("../registry/route-battery.jsonl", import.meta.url), "utf8")
  .split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
let rOk = 0, rN = 0, hit = 0, hitN = 0, clean = 0, cleanN = 0, listed = 0, wanted = 0, bytes = 0;
const misses = [];
for (const c of cases) {
  const plan = route(c.task);
  const got = plan.invoke.skills.filter((s) => s.combo === "task").map((s) => s.skill);
  bytes += JSON.stringify(plan).length;
  listed += got.length;
  const id = plan.recipe.id;
  const bad = [];
  if (c.recipe) { rN++; if (c.recipe.includes(id)) rOk++; else bad.push(`recipe=${id}`); }
  if (c.skills && !c.skills.length) { cleanN++; if (!got.length) clean++; else bad.push(`noise=${got}`); }
  else if (c.skills) {
    // a skill already listed by the recipe's combos counts as delivered
    hitN++; const all = plan.invoke.skills.map((s) => s.skill);
    if (c.skills.some((s) => all.includes(s))) hit++; else bad.push(`skills=${got}`);
    wanted += got.filter((g) => c.skills.includes(g)).length;
  }
  if (bad.length) misses.push(`${c.task.slice(0, 60).replace(/\n/g, " ")} :: ${bad.join(" ")}`);
}
console.log(JSON.stringify({ cases: cases.length, recipeOk: `${rOk}/${rN}`, skillHit: `${hit}/${hitN}`, noSkillClean: `${clean}/${cleanN}`, taskSkillsPerPrompt: +(listed / cases.length).toFixed(2), avgPlanBytes: Math.round(bytes / cases.length) }));
if (process.argv.includes("-v")) console.log(misses.join("\n"));
