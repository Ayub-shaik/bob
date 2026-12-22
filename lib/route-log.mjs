// Measured by bob itself on every `bob route`; no prompt text is stored.
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { BOB_HOME } from "./paths.mjs";

export function logRoute(plan, ms) {
  try {
    const dir = join(BOB_HOME, "telemetry");
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "routes.jsonl"), JSON.stringify({
      timestamp: new Date().toISOString(),
      recipe_id: plan.recipe.id,
      router: plan.router,
      task_skills: plan.invoke.skills.filter((s) => s.combo === "task").map((s) => s.skill),
      ms,
    }) + "\n", { mode: 0o600 });
  } catch {
    /* telemetry must never break routing */
  }
}
