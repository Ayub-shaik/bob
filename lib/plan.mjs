import { mkdirSync, writeFileSync } from "node:fs";
import { BOB_HOME, PLAN_PATH } from "./paths.mjs";
import { scrub } from "./util.mjs";

/**
 * Normalize plan + always persist ~/.bob/current-plan.json
 */
export function finalizePlan(plan, extras = {}) {
  const out = {
    ...plan,
    task: scrub(plan.task),
    router: extras.router || plan.router || "keyword",
    confidence: extras.confidence ?? plan.confidence ?? null,
    brainFallback: extras.brainFallback ?? false,
    planPath: PLAN_PATH,
    updated: new Date().toISOString(),
  };
  try {
    mkdirSync(BOB_HOME, { recursive: true });
    writeFileSync(PLAN_PATH, JSON.stringify(out, null, 2));
  } catch (e) {
    out.planWriteError = String(e.message || e);
  }
  return out;
}

export { PLAN_PATH };
