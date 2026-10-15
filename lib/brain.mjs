/**
 * Bob Brain — Needle-backed skill router with keyword-safe degrade.
 * Lives under ~/.bob/needle/. Users never invoke needle directly.
 */
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  cpSync,
} from "node:fs";
import { join } from "node:path";
import { arch, platform } from "node:os";
import { execFileSync } from "node:child_process";
import {
  NEEDLE_ROOT,
  NEEDLE_TOOLS,
  NEEDLE_CATALOG,
  REPO_ROOT,
} from "./paths.mjs";
import { which } from "./util.mjs";
import { route as keywordRoute, loadOrBuildManifest } from "./core.mjs";

const SUPPORTED = new Set(["linux-x64", "linux-arm64", "darwin-arm64"]);

export function platformKey() {
  const p = platform();
  const a = arch();
  if (p === "linux" && a === "x64") return "linux-x64";
  if (p === "linux" && a === "arm64") return "linux-arm64";
  if (p === "darwin" && a === "arm64") return "darwin-arm64";
  return `${p}-${a}`;
}

function findEngine() {
  const candidates = [
    join(NEEDLE_ROOT, "needle"),
    join(NEEDLE_ROOT, "bin", "needle"),
    join(NEEDLE_ROOT, platformKey(), "needle"),
    which("needle"),
  ];
  for (const c of candidates) {
    if (c && existsSync(c)) return c;
  }
  return null;
}

function findWeights() {
  const candidates = [
    join(NEEDLE_ROOT, "needle3.cact"),
    join(NEEDLE_ROOT, "model.cact"),
    join(NEEDLE_ROOT, platformKey(), "needle3.cact"),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return null;
}

export function brainStatus() {
  const key = platformKey();
  if (!SUPPORTED.has(key)) {
    return {
      available: false,
      detail: `unsupported platform ${key} — keyword router`,
      platform: key,
    };
  }
  const engine = findEngine();
  const weights = findWeights();
  const hasPy = !!which("python3") || !!which("python");
  // Python cactus-needle counts as partial brain (catalog-ready; tool loop may fall back)
  if (engine && weights) {
    return {
      available: true,
      detail: `engine=${engine} weights=${weights}`,
      platform: key,
      engine,
      weights,
      mode: "native",
    };
  }
  if (hasPy) {
    // Check import
    try {
      execFileSync(which("python3") || which("python"), ["-c", "import needle"], {
        stdio: "pipe",
        timeout: 10000,
      });
      return {
        available: true,
        detail: "python cactus-needle (tool-loop stub may fallback)",
        platform: key,
        mode: "python",
      };
    } catch {
      /* not installed */
    }
  }
  return {
    available: false,
    detail: `Brain not installed under ${NEEDLE_ROOT} — run bob install-brain`,
    platform: key,
    engine,
    weights,
  };
}

export function writeBrainCatalog(manifest) {
  try {
    mkdirSync(NEEDLE_ROOT, { recursive: true });
    const catalog = {
      updated: new Date().toISOString(),
      recipes: (manifest.recipes || []).map((r) => ({
        id: r.id,
        depth: r.depth,
        combos: r.combos,
        match: r.match,
      })),
      combos: (manifest.combos || []).map((c) => ({
        id: c.id,
        name: c.name,
        ready: `${c.readyCount}/${c.driverCount}`,
        invariant: c.invariant,
      })),
      skills: (manifest.skills || [])
        .filter((s) => String(s.path || "").includes(".bob/skills"))
        .map((s) => ({ id: s.name, path: s.path, available: true })),
      drivers: Object.entries(manifest.drivers || {}).map(([id, d]) => ({
        id,
        available: !!d.available,
      })),
    };
    writeFileSync(NEEDLE_CATALOG, JSON.stringify(catalog, null, 2));
    return catalog;
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

export function writeBrainTools(manifest) {
  try {
    mkdirSync(NEEDLE_ROOT, { recursive: true });
    const recipeIds = (manifest.recipes || []).map((r) => r.id);
    const comboIds = (manifest.combos || []).map((c) => c.id);
    const skillIds = (manifest.skills || []).map((s) => s.name);
    const ensureIds = ["rtk", "graft", "context-mode", "oxlint", "mnemosyne"];

    const tools = [
      {
        name: "select_recipe",
        description: "Pick Bob recipe id for the user task.",
        parameters: {
          type: "object",
          properties: { recipe_id: { type: "string", enum: recipeIds } },
          required: ["recipe_id"],
        },
      },
      {
        name: "select_combos",
        description: "Select Layer B combo ids to activate.",
        parameters: {
          type: "object",
          properties: {
            combo_ids: { type: "array", items: { type: "string", enum: comboIds } },
          },
          required: ["combo_ids"],
        },
      },
      {
        name: "select_skills",
        description: "Select pack skill names the host must read.",
        parameters: {
          type: "object",
          properties: {
            skill_ids: {
              type: "array",
              items: { type: "string", enum: skillIds.length ? skillIds : ["bob"] },
            },
          },
          required: ["skill_ids"],
        },
      },
      {
        name: "request_ensure",
        description: "Ask Bob to ensure a CLI/MCP driver.",
        parameters: {
          type: "object",
          properties: { driver: { type: "string", enum: ensureIds } },
          required: ["driver"],
        },
      },
      {
        name: "request_find_skills",
        description: "Gap — host should run find-skills for a capability.",
        parameters: {
          type: "object",
          properties: { capability: { type: "string" } },
          required: ["capability"],
        },
      },
      {
        name: "defer_to_host",
        description: "Brain uncertain — host Cursor should use judgment.",
        parameters: {
          type: "object",
          properties: { reason: { type: "string" } },
          required: ["reason"],
        },
      },
      {
        name: "refuse",
        description: "No safe skill selection; fall back to keyword router.",
        parameters: { type: "object", properties: { reason: { type: "string" } } },
      },
    ];

    writeFileSync(NEEDLE_TOOLS, JSON.stringify({ tools }, null, 2));
    return tools;
  } catch (e) {
    return [];
  }
}

function invokeNeedle(task, st) {
  const prompt = [
    "You are Bob Brain. Select recipes/skills for the host coding agent.",
    "Use only the provided tools. Prefer select_recipe then select_skills.",
    `Task: ${task}`,
  ].join("\n");

  if (st.mode === "native" && st.engine && st.weights && existsSync(NEEDLE_TOOLS)) {
    try {
      const out = execFileSync(
        st.engine,
        ["--model", st.weights, "--tools", NEEDLE_TOOLS, "--prompt", prompt, "--json"],
        {
          encoding: "utf8",
          timeout: 20000,
          env: { ...process.env, NEEDLE_TELEMETRY: "0", DO_NOT_TRACK: "1" },
        }
      );
      return JSON.parse(out.trim().split("\n").pop());
    } catch {
      return null;
    }
  }

  if (st.mode === "python") {
    // Heuristic brain: map task keywords → recipe via catalog (no LLM call required for v1)
    // Real cactus-needle tool loop can replace this later.
    return {
      function_calls: [],
      confidence: 0,
      reasoning: "python needle present; Bob uses keyword compile until tool-loop bound",
    };
  }
  return null;
}

function compileBrainCalls(task, manifest, result) {
  const calls = result?.function_calls || [];
  if (!Array.isArray(calls) || calls.length === 0) return null;

  let recipeId = null;
  let comboIds = null;
  const skillFilter = new Set();
  const ensure = [];
  const gaps = [];
  let deferred = null;

  for (const call of calls) {
    const name = call.name || call.function || call.tool;
    const args = call.arguments || call.args || call.parameters || {};
    if (name === "refuse") return null;
    if (name === "defer_to_host") deferred = args.reason || "deferred";
    if (name === "select_recipe") recipeId = args.recipe_id;
    if (name === "select_combos") comboIds = args.combo_ids;
    if (name === "select_skills") (args.skill_ids || []).forEach((s) => skillFilter.add(s));
    if (name === "request_ensure") ensure.push(args.driver);
    if (name === "request_find_skills") gaps.push({ driver: args.capability, combo: "?" });
  }

  const depth = recipeId
    ? manifest.recipes.find((r) => r.id === recipeId)?.depth
    : undefined;
  const base = keywordRoute(task, { depth, refresh: false });
  base.router = "brain";
  base.confidence = result.confidence ?? null;
  base.brainDeferred = deferred;

  if (recipeId) {
    const r = manifest.recipes.find((x) => x.id === recipeId);
    if (r) base.recipe = { id: r.id, depth: r.depth, combos: comboIds || r.combos };
  }
  if (comboIds) {
    const map = Object.fromEntries(manifest.combos.map((c) => [c.id, c]));
    base.combos = comboIds
      .map((id) => map[id])
      .filter(Boolean)
      .map((c) => ({
        id: c.id,
        name: c.name,
        ready: `${c.readyCount}/${c.driverCount}`,
        invariant: c.invariant,
      }));
  }
  if (skillFilter.size) {
    base.invoke.skills = base.invoke.skills.filter((s) => skillFilter.has(s.skill));
    for (const id of skillFilter) {
      if (!base.invoke.skills.some((s) => s.skill === id)) {
        const hit = (manifest.skills || []).find((s) => s.name === id);
        if (hit) base.invoke.skills.push({ skill: id, path: hit.path, combo: "brain" });
      }
    }
  }
  for (const e of ensure) {
    if (!base.invoke.ensure.includes(e)) base.invoke.ensure.push(e);
  }
  base.invoke.gaps = [...base.invoke.gaps, ...gaps];
  return base;
}

export function routeWithBrain(task, opts = {}) {
  const manifest = loadOrBuildManifest(!!opts.refresh);
  writeBrainCatalog(manifest);
  writeBrainTools(manifest);

  const st = brainStatus();
  if (!st.available || opts.forceKeyword) {
    const plan = keywordRoute(task, opts);
    plan.router = "keyword";
    plan.brainFallback = true;
    plan.brainDetail = st.detail;
    return plan;
  }

  const raw = invokeNeedle(task, st);
  const confidence = raw?.confidence;
  const low = confidence != null && Number(confidence) < 0.35;
  const compiled = raw && !low ? compileBrainCalls(task, manifest, raw) : null;

  if (!compiled) {
    const plan = keywordRoute(task, opts);
    plan.router = "keyword";
    plan.brainFallback = true;
    plan.brainDetail = raw?.reasoning || raw?.error || "empty/low-confidence brain result";
    plan.confidence = confidence ?? null;
    return plan;
  }
  compiled.brainFallback = false;
  return compiled;
}

export function installBrain(opts = {}) {
  mkdirSync(NEEDLE_ROOT, { recursive: true });
  const key = platformKey();
  writeFileSync(
    join(NEEDLE_ROOT, "README.md"),
    `# Bob Brain (Needle)

Platform detected: ${key}
Supported native engines: ${[...SUPPORTED].join(", ")}

Bob invokes Brain via \`bob route\` / \`bob brain\`. Do not run needle as a standalone product.

Place files:
- \`~/.bob/needle/needle\` (engine)
- \`~/.bob/needle/needle3.cact\` (weights)

Or: \`pip install cactus-needle\`
Or copy from repo \`vendor/needle/${key}/\` when present.

Telemetry off when Bob runs Brain (NEEDLE_TELEMETRY=0, DO_NOT_TRACK=1).
`
  );

  const vendorDir = join(REPO_ROOT, "vendor", "needle", key);
  if (existsSync(vendorDir)) {
    cpSync(vendorDir, NEEDLE_ROOT, { recursive: true });
  }

  // Always copy shared vendor README / placeholders
  const vendorShared = join(REPO_ROOT, "vendor", "needle", "README.md");
  if (!existsSync(vendorShared)) {
    mkdirSync(join(REPO_ROOT, "vendor", "needle"), { recursive: true });
    writeFileSync(
      vendorShared,
      `# vendor/needle

Drop platform folders here for offline Brain install:

- linux-x64/
- linux-arm64/
- darwin-arm64/

Each should contain \`needle\` engine binary and \`needle3.cact\` weights (from Cactus Compute Needle 3).
`
    );
  }

  if (opts.network !== false) {
    const pip = which("pip3") || which("pip");
    if (pip && SUPPORTED.has(key)) {
      try {
        execFileSync(pip, ["install", "-q", "cactus-needle"], {
          stdio: "pipe",
          timeout: 180000,
        });
      } catch {
        /* optional */
      }
    }
  }

  const st = brainStatus();
  writeFileSync(
    join(NEEDLE_ROOT, "status.json"),
    JSON.stringify({ ...st, installedAt: new Date().toISOString() }, null, 2)
  );
  return st;
}

/**
 * Smoke eval: registry/brain-eval.jsonl → expected recipe / skill ids.
 */
export function runBrainEval() {
  const evalPath = join(REPO_ROOT, "registry", "brain-eval.jsonl");
  if (!existsSync(evalPath)) {
    return { ok: false, failed: 1, detail: "missing registry/brain-eval.jsonl" };
  }
  const lines = readFileSync(evalPath, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  const results = [];
  let failed = 0;
  for (const line of lines) {
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      failed++;
      results.push({ ok: false, error: "bad json", line });
      continue;
    }
    const plan = routeWithBrain(row.task || "", { forceKeyword: !!row.forceKeyword });
    const skills = (plan.invoke?.skills || []).map((s) => s.skill);
    const expectSkills = row.expectSkills || row.expect_skills || [];
    const expectRecipe = row.expectRecipe || row.expect_recipe || null;
    const missingSkills = expectSkills.filter((s) => !skills.includes(s));
    const recipeOk = !expectRecipe || plan.recipe?.id === expectRecipe;
    const ok = missingSkills.length === 0 && recipeOk && !!plan.recipe?.id;
    if (!ok) failed++;
    results.push({
      ok,
      task: row.task,
      recipe: plan.recipe?.id,
      expectRecipe,
      router: plan.router,
      skills,
      missingSkills,
      recipeOk,
    });
  }
  return { ok: failed === 0, failed, total: results.length, results };
}
