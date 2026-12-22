#!/usr/bin/env node
/**
 * Bob CLI — thin dispatcher. Logic lives in lib/*.
 */
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import {
  installPack,
  printRouteHuman,
  cmdRefresh,
  cmdDoctor,
  mergeMcpExample,
  cmdStatus,
  cmdPlug,
  buildManifest,
} from "../lib/core.mjs";
import { finalizePlan, PLAN_PATH } from "../lib/plan.mjs";
import {
  routeWithBrain,
  installBrain,
  brainStatus,
  writeBrainCatalog,
  writeBrainTools,
  runBrainEval,
} from "../lib/brain.mjs";
import { shellQuote } from "../lib/util.mjs";
import { logRoute } from "../lib/route-log.mjs";

function usage() {
  console.log(`Bob orchestrator

Usage:
  bob install              Skill pack → ~/.bob/skills + consent + refresh
  bob install-pack         Same as install (pack only)
  bob install-brain        Try install Needle Brain under ~/.bob/needle/
  bob merge-mcp            Merge mcp-config.example.json (non-destructive)
  bob doctor [--full]      Tier 1.5 health; --full requires Brain for Full Bob
  bob refresh              Manifest + Brain tools.json/catalog
  bob route [--json] [--keyword] [--depth <d>] <task>
  bob brain <task>         Same as route (Brain-first with keyword fallback)
  bob brain-eval           Smoke eval vs registry/brain-eval.jsonl
  bob status               Manifest stats
  bob plug <skill-name>    Classify a newly installed skill
  bob ensure <tool>        Delegate to bob-ensure
  bob telemetry …          Delegate to bob-telemetry
  bob dashboard …          Delegate to bob-dashboard

Plan file: ${PLAN_PATH}
On awaken: bob route --json "<task>" then Read ~/.bob/current-plan.json
`);
}

function doRefresh() {
  cmdRefresh();
  try {
    const m = buildManifest();
    writeBrainCatalog(m);
    writeBrainTools(m);
    console.log("Brain catalog + tools.json refreshed under ~/.bob/needle/");
  } catch (e) {
    console.warn("Brain catalog skip:", e.message || e);
  }
}

function doRoute(argv, { forceKeyword = false } = {}) {
  let depth = null;
  let refresh = false;
  let json = false;
  let keyword = forceKeyword;
  const parts = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--json") json = true;
    else if (argv[i] === "--refresh") refresh = true;
    else if (argv[i] === "--keyword") keyword = true;
    else if (argv[i] === "--depth") depth = argv[++i];
    else parts.push(argv[i]);
  }
  const task = parts.join(" ").replace(/^["']|["']$/g, "");
  const t0 = Date.now();
  const raw = routeWithBrain(task, { depth, refresh, forceKeyword: keyword });
  const plan = finalizePlan(raw, {
    router: raw.router || "keyword",
    confidence: raw.confidence,
    brainFallback: !!raw.brainFallback,
  });
  logRoute(plan, Date.now() - t0);
  if (json) console.log(JSON.stringify(plan, null, 2));
  else {
    printRouteHuman(plan);
    console.log(`Router: ${plan.router}${plan.brainFallback ? " (fallback)" : ""}`);
    console.log(`Plan:   ${plan.planPath}`);
  }
  return plan;
}

function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (!cmd || cmd === "-h" || cmd === "--help") {
    usage();
    process.exit(0);
  }

  if (cmd === "refresh" || cmd === "registry") {
    doRefresh();
    return;
  }
  if (cmd === "install" || cmd === "install-pack") {
    console.log("Bob skill-pack install (consent implied by running this command)\n");
    const { lock, failedReq, consent, packRoot } = installPack({
      network: !argv.includes("--offline"),
      ensureDrivers: !argv.includes("--skills-only"),
    });
    const ok = lock.skills.filter((s) => s.ok).length;
    console.log(`Pack root: ${packRoot}`);
    console.log(`Consent:   ${consent}`);
    console.log(`Skills:    ${ok}/${lock.skills.length} installed`);
    for (const s of lock.skills) {
      const mark = s.ok ? "ok" : "FAIL";
      console.log(
        `  [${mark}] ${s.id}${s.via ? " ← " + s.via : ""}${s.error ? " (" + s.error + ")" : ""}`
      );
    }
    if (lock.drivers?.length) {
      console.log("Drivers (bob-ensure):");
      for (const d of lock.drivers) console.log(`  [${d.ok ? "ok" : "miss"}] ${d.id}`);
    }
    if (failedReq.length) {
      console.error("\nRequired skills missing:", failedReq.map((f) => f.id).join(", "));
      process.exit(1);
    }
    doRefresh();
    console.log("\nNext: bob merge-mcp && bob install-brain && bob doctor");
    return;
  }
  if (cmd === "install-brain") {
    const r = installBrain({ network: !argv.includes("--offline") });
    console.log(JSON.stringify(r, null, 2));
    const st = brainStatus();
    console.log(st.available ? `[ok] Brain: ${st.detail}` : `[warn] Brain: ${st.detail}`);
    return;
  }
  if (cmd === "merge-mcp") {
    mergeMcpExample();
    return;
  }
  if (cmd === "doctor") {
    cmdDoctor({ full: argv.includes("--full") });
    return;
  }
  if (cmd === "status") {
    cmdStatus();
    return;
  }
  if (cmd === "plug") {
    cmdPlug(argv[1] || "");
    return;
  }
  if (cmd === "ensure") {
    execSync(`bob-ensure ${argv.slice(1).map(shellQuote).join(" ")}`, { stdio: "inherit" });
    return;
  }
  if (cmd === "telemetry") {
    execSync(`bob-telemetry ${argv.slice(1).map(shellQuote).join(" ")}`, { stdio: "inherit" });
    return;
  }
  if (cmd === "dashboard") {
    execSync(`bob-dashboard ${argv.slice(1).map(shellQuote).join(" ")}`, { stdio: "inherit" });
    return;
  }
  if (cmd === "brain-eval") {
    const report = runBrainEval();
    console.log(JSON.stringify(report, null, 2));
    if (report.failed) process.exitCode = 1;
    return;
  }
  if (cmd === "route" || cmd === "brain") {
    doRoute(argv.slice(1), { forceKeyword: argv.includes("--keyword") });
    return;
  }

  // bare leftovers → route
  doRoute(argv);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main();
