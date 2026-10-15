/**
 * Bob core — manifest, pack install, keyword route, doctor, mcp merge.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  cpSync,
  rmSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { execSync } from "node:child_process";
import {
  REPO_ROOT,
  BOB_HOME,
  MANIFEST_PATH,
  SEED_PATH,
  PACK_PATH,
  PACK_ROOT,
  CONSENT_PATH,
  PACK_LOCK_PATH,
  SKILL_ROOTS,
} from "./paths.mjs";
import { expandHome, loadJson, which, shellQuote, parseSkillFrontmatter } from "./util.mjs";
import { NEEDLE_ROOT, NEEDLE_TOOLS, PLAN_PATH } from "./paths.mjs";

export function scanSkills() {
  const byName = new Map();
  for (const root of SKILL_ROOTS) {
    if (!existsSync(root)) continue;
    let entries = [];
    try {
      entries = readdirSync(root);
    } catch {
      continue;
    }
    for (const ent of entries) {
      const skillMd = join(root, ent, "SKILL.md");
      if (!existsSync(skillMd)) continue;
      let text = "";
      try {
        text = readFileSync(skillMd, "utf8");
      } catch {
        continue;
      }
      const fm = parseSkillFrontmatter(text);
      const name = fm.name || ent;
      const prev = byName.get(name);
      const rec = {
        name,
        id: ent,
        path: skillMd,
        root,
        description: (fm.description || "").slice(0, 400),
        bobManaged: root === PACK_ROOT || /Bob-managed skill/i.test(text),
      };
      // Prefer Bob pack over host duplicates
      if (!prev || root === PACK_ROOT) byName.set(name, rec);
      else if (!prev.bobManaged && root.includes(".cursor/skills")) byName.set(name, rec);
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function stampBobManaged(text, id) {
  if (/Bob-managed skill/i.test(text)) return text;
  const notice =
    `Bob-managed skill (${id}). Invoke only via \`bob route\` / the bob skill — not as a standalone Cursor entry.`;
  if (text.startsWith("---")) {
    return text.replace(
      /^---\r?\n/,
      `---\nbob_managed: true\nbob_invoke_only: true\n`
    ).replace(
      /(description:\s*>-?\s*\n)/,
      `$1  ${notice}\n`
    ).replace(
      /(description:\s*["'])([^"']*)/,
      `$1${notice} $2`
    );
  }
  return `<!-- ${notice} -->\n` + text;
}

function writeStubSkill(destDir, id, combo) {
  mkdirSync(destDir, { recursive: true });
  const body = `---
name: ${id}
bob_managed: true
bob_invoke_only: true
description: >
  Bob-managed skill (${id}). Stub — install a real implementation via find-skills
  then bob refresh. Combo hint: ${combo || "unassigned"}. Invoke only via bob route.
---

# ${id} (Bob stub)

This placeholder was installed by \`bob install-pack\` because no host copy was found.

1. Run / discover with **find-skills**
2. Install the real skill
3. \`bob install-pack\` again (or copy into \`~/.bob/skills/${id}/\`)
4. \`bob refresh\`
`;
  writeFileSync(join(destDir, "SKILL.md"), body);
}

function copySkillDir(srcDir, destDir, id) {
  mkdirSync(dirname(destDir), { recursive: true });
  if (existsSync(destDir)) rmSync(destDir, { recursive: true, force: true });
  cpSync(srcDir, destDir, { recursive: true });
  const skillMd = join(destDir, "SKILL.md");
  if (existsSync(skillMd)) {
    const stamped = stampBobManaged(readFileSync(skillMd, "utf8"), id);
    writeFileSync(skillMd, stamped);
  }
}

function findHostSkillDir(id, roots) {
  for (const root of roots.map(expandHome)) {
    if (!existsSync(root)) continue;
    const direct = join(root, id);
    if (existsSync(join(direct, "SKILL.md"))) return direct;
    for (const ent of readdirSync(root)) {
      const p = join(root, ent);
      if (!existsSync(join(p, "SKILL.md"))) continue;
      if (ent === id || ent.includes(id) || id.includes(ent)) return p;
    }
  }
  return null;
}

function installFromGit(url, subdir, destDir, id) {
  const tmp = join(BOB_HOME, ".tmp-pack", id);
  mkdirSync(dirname(tmp), { recursive: true });
  if (existsSync(tmp)) rmSync(tmp, { recursive: true, force: true });
  execSync(`git clone --depth 1 ${shellQuote(url)} ${shellQuote(tmp)}`, {
    stdio: "pipe",
  });
  const src = subdir ? join(tmp, subdir) : tmp;
  if (!existsSync(join(src, "SKILL.md"))) {
    throw new Error(`No SKILL.md in ${url} ${subdir || ""}`);
  }
  copySkillDir(src, destDir, id);
  rmSync(tmp, { recursive: true, force: true });
}

/**
 * One-shot skill pack: consent + copy/clone into ~/.bob/skills + optional drivers.
 * Cursor public entry remains ~/.cursor/skills/bob only (install.sh).
 */
export function installPack(opts = {}) {
  const pack = loadJson(PACK_PATH);
  if (!pack) throw new Error(`Missing ${PACK_PATH}`);
  mkdirSync(PACK_ROOT, { recursive: true });
  mkdirSync(BOB_HOME, { recursive: true });

  const consentText = `${pack.consent}\n\nAgreed-at: ${new Date().toISOString()}\nRepo: ${REPO_ROOT}\n`;
  writeFileSync(CONSENT_PATH, consentText);

  const results = [];
  for (const skill of pack.skills || []) {
    const dest = join(PACK_ROOT, skill.id);
    let ok = false;
    let via = null;
    let err = null;
    for (const src of skill.sources || []) {
      try {
        if (src.type === "vendored") {
          const srcDir = join(REPO_ROOT, src.path);
          if (existsSync(join(srcDir, "SKILL.md"))) {
            copySkillDir(srcDir, dest, skill.id);
            ok = true;
            via = `vendored:${src.path}`;
            break;
          }
        } else if (src.type === "copy-from-host") {
          const found = findHostSkillDir(skill.id, src.roots || []);
          if (found) {
            copySkillDir(found, dest, skill.id);
            ok = true;
            via = `copy:${found}`;
            break;
          }
        } else if (src.type === "git" && opts.network !== false) {
          installFromGit(src.url, src.subdir, dest, skill.id);
          ok = true;
          via = `git:${src.url}`;
          break;
        }
      } catch (e) {
        err = String(e.message || e);
      }
    }
    if (!ok && skill.stubIfMissing) {
      writeStubSkill(dest, skill.id, skill.combo);
      ok = true;
      via = "stub";
    }
    results.push({
      id: skill.id,
      required: !!skill.required,
      ok,
      via,
      error: ok ? null : err || "not-found",
      path: ok ? join(dest, "SKILL.md") : null,
    });
  }

  const driverResults = [];
  if (opts.ensureDrivers !== false) {
    for (const d of pack.drivers || []) {
      if (!d.ensure) continue;
      try {
        execSync(`bob-ensure ${d.ensure}`, { stdio: "pipe" });
        driverResults.push({ id: d.id, ok: true });
      } catch {
        driverResults.push({
          id: d.id,
          ok: false,
          note: d.required ? "required-missing" : "optional-missing",
        });
      }
    }
  }

  const lock = {
    updated: new Date().toISOString(),
    packRoot: PACK_ROOT,
    consent: CONSENT_PATH,
    skills: results,
    drivers: driverResults,
  };
  writeFileSync(PACK_LOCK_PATH, JSON.stringify(lock, null, 2));

  const failedReq = results.filter((r) => r.required && !r.ok);
  buildManifest();
  return { lock, failedReq, consent: CONSENT_PATH, packRoot: PACK_ROOT };
}
export function scanMcp() {
  const paths = [
    join(homedir(), ".cursor", "mcp.json"),
    join(homedir(), ".config", "Cursor", "User", "mcp.json"),
  ];
  const servers = {};
  for (const p of paths) {
    const j = loadJson(p);
    if (!j) continue;
    const block = j.mcpServers || j;
    if (typeof block !== "object") continue;
    for (const [k, v] of Object.entries(block)) {
      if (k.startsWith("_")) continue;
      if (v && typeof v === "object") servers[k] = { configPath: p, command: v.command || null };
    }
  }
  return servers;
}

function resolveDriver(name, aliases, skills, mcp, clis, stack = new Set()) {
  if (stack.has(name)) {
    return { name, available: false, via: [], missing: true };
  }
  stack.add(name);
  const alias = aliases[name] || {};
  const status = { name, available: false, via: [], missing: true };
  const skillNames = alias.skill || [name];
  for (const s of skillNames) {
    const hit = skills.find(
      (sk) => sk.name === s || sk.id === s || sk.name.includes(s) || sk.id.includes(s)
    );
    if (hit) {
      status.available = true;
      status.missing = false;
      status.via.push({ type: "skill", ref: hit.name, path: hit.path });
    }
  }
  for (const m of alias.mcp || []) {
    if (mcp[m] || Object.keys(mcp).some((k) => k === m || k.endsWith("-" + m) || k.includes(m))) {
      const key = mcp[m] ? m : Object.keys(mcp).find((k) => k.includes(m));
      status.available = true;
      status.missing = false;
      status.via.push({ type: "mcp", ref: key });
    }
  }
  for (const c of alias.cli || []) {
    const p = which(c);
    if (p) {
      status.available = true;
      status.missing = false;
      status.via.push({ type: "cli", ref: c, path: p });
      clis[c] = p;
    }
  }
  if (alias.ensure) status.ensure = alias.ensure;
  if (alias.rule) {
    status.rule = alias.rule;
    for (const r of alias.rule) {
      const rp = join(homedir(), ".cursor", "rules", `${r}.mdc`);
      if (existsSync(rp)) {
        status.available = true;
        status.missing = false;
        status.via.push({ type: "rule", ref: r, path: rp });
      }
    }
  }
  if (alias.satisfiedBy) {
    for (const parent of alias.satisfiedBy) {
      const p = resolveDriver(parent, aliases, skills, mcp, clis, stack);
      if (p.available) {
        status.available = true;
        status.missing = false;
        status.via.push({ type: "via-parent", ref: parent });
      }
    }
  }
  stack.delete(name);
  return status;
}

function classifyUnassigned(skill, combos) {
  const blob = `${skill.name} ${skill.description}`.toLowerCase();
  const hints = [
    ["Token Diet", ["token", "context", "compact", "rtk", "diet"]],
    ["Memory Bus", ["memory", "mnemosyne", "handoff", "recall"]],
    ["AST Graph", ["graft", "ast", "symbol", "code map"]],
    ["Gesture Trace", ["gesture", "touch", "swipe", "artemis", "computer"]],
    ["State Reality", ["browser", "playwright", "qa", "record", "screenshot"]],
    ["Static Preflight", ["lint", "skill", "find-skill", "typecheck"]],
    ["Audit Pipeline", ["review", "acceptance", "supervisor", "ponytail", "bugbot"]],
    ["Invariant Lock", ["requirement", "spec", "checklist"]],
    ["Worktree ISO", ["worktree", "orca", "isolate"]],
  ];
  for (const [comboName, keys] of hints) {
    if (keys.some((k) => blob.includes(k))) {
      const c = combos.find((x) => x.name === comboName);
      return c ? c.id : null;
    }
  }
  return null;
}

export function buildManifest() {
  const seed = loadJson(SEED_PATH);
  if (!seed) throw new Error(`Missing seed: ${SEED_PATH}`);
  const skills = scanSkills();
  const mcp = scanMcp();
  const clis = {};
  const drivers = {};
  const allDriverNames = new Set();
  for (const c of seed.combos) for (const d of c.drivers) allDriverNames.add(d);
  for (const d of Object.keys(seed.driverAliases || {})) allDriverNames.add(d);

  for (const name of [...allDriverNames].sort()) {
    drivers[name] = resolveDriver(name, seed.driverAliases || {}, skills, mcp, clis);
  }

  const assignedSkillNames = new Set();
  for (const d of Object.values(drivers)) {
    for (const v of d.via) if (v.type === "skill") assignedSkillNames.add(v.ref);
  }

  const unassigned = [];
  for (const sk of skills) {
    if (assignedSkillNames.has(sk.name)) continue;
    // skip bob itself
    if (sk.name === "bob") continue;
    const suggest = classifyUnassigned(sk, seed.combos);
    unassigned.push({
      name: sk.name,
      path: sk.path,
      suggestedCombo: suggest,
      description: sk.description.slice(0, 200),
    });
  }

  const combos = seed.combos.map((c) => ({
    ...c,
    driversResolved: c.drivers.map((d) => ({
      name: d,
      available: !!drivers[d]?.available,
      via: drivers[d]?.via || [],
    })),
    readyCount: c.drivers.filter((d) => drivers[d]?.available).length,
    driverCount: c.drivers.length,
  }));

  const manifest = {
    version: seed.version,
    updated: new Date().toISOString(),
    paths: { seed: SEED_PATH, manifest: MANIFEST_PATH },
    skills: skills.map((s) => ({ name: s.name, path: s.path, root: s.root })),
    mcpServers: Object.keys(mcp),
    clis,
    drivers,
    combos,
    recipes: seed.recipes,
    toolOrder: seed.toolOrder,
    unassigned,
    stats: {
      skills: skills.length,
      mcp: Object.keys(mcp).length,
      drivers: Object.keys(drivers).length,
      driversAvailable: Object.values(drivers).filter((d) => d.available).length,
      combos: combos.length,
      unassigned: unassigned.length,
    },
  };

  mkdirSync(BOB_HOME, { recursive: true });
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  // repo mirror for git visibility (optional)
  const mirror = join(REPO_ROOT, "registry", "manifest.generated.json");
  writeFileSync(mirror, JSON.stringify({ ...manifest, note: "generated; runtime copy is ~/.bob/manifest.json" }, null, 2));
  return manifest;
}

export function loadOrBuildManifest(refresh) {
  if (refresh || !existsSync(MANIFEST_PATH)) return buildManifest();
  return loadJson(MANIFEST_PATH);
}

export function pickRecipe(task, manifest, depthOverride) {
  const text = (task || "").toLowerCase();
  if (depthOverride) {
    const byDepth = manifest.recipes.find((r) => r.depth === depthOverride);
    if (byDepth) return byDepth;
  }
  let best = null;
  let bestScore = -1;
  for (const r of manifest.recipes) {
    let score = 0;
    for (const m of r.match || []) {
      if (text.includes(m.toLowerCase())) score += m.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  // default: audit only when the task is about bob itself, else small
  if (bestScore <= 0) {
    const bobLike = /\bbob\b/.test(text);
    return (
      (bobLike && manifest.recipes.find((r) => r.id === "R-audit")) ||
      manifest.recipes.find((r) => r.depth === "small") ||
      manifest.recipes[0]
    );
  }
  return best;
}

const SKILL_BOILERPLATE = new Set([
  "when", "user", "wants", "skill", "skills", "cursor", "code", "task", "tasks",
  "help", "using", "used", "make", "does", "with", "from", "that", "this", "your",
  "into", "only", "also", "have", "need", "needs", "should", "would", "about",
  "after", "before", "their", "them", "they", "will", "just", "like", "than",
  "then", "each", "some", "such", "other", "where", "which", "while", "through",
  "agent", "please", "based", "every",
]);

const TASK_SKILL_INTENTS = [
  { re: /layout|redesign|landing|visual|typography|frontend|\bui\b|\bux\b|polish|spacing|hierarchy/, skills: ["impeccable", "web-design-guidelines", "design-taste-frontend"] },
  { re: /android|\bapk\b|react native|phone/, skills: ["artemis", "vercel-react-native-skills"] },
  { re: /gesture|swipe|touch|scroll|sticky|jump|vibrate/, skills: ["artemis", "computer-use", "investigate"] },
  { re: /\bwhy\b|investigate|root cause|failing|broken/, skills: ["investigate"] },
  { re: /deploy|vercel|preview url/, skills: ["vercel-cli-with-tokens", "deploy-with-vercel"] },
  { re: /\breact\b|next\.?js/, skills: ["vercel-react-best-practices", "vercel-composition-patterns"] },
  { re: /view transition|animate|animation|motion/, skills: ["vercel-react-view-transitions", "impeccable"] },
  { re: /research|look up|github|reddit|what do people|docs online/, skills: ["agent-reach"] },
  { re: /stealth|bypass|camofox|advanced browser/, skills: ["camofox-browser"] },
  { re: /architecture|diagram|map the system|topology|structure/, skills: ["topology-mapper"] },
  { re: /diagram|architecture map|flowchart|visualize/, skills: ["archify", "visualize"] },
  { re: /pull request|\bprs?\b|split.*commit/, skills: ["split-to-prs"] },
  { re: /security review|vulnerab/, skills: ["review-security"] },
  { re: /browser|screenshot|qa pass|end to end/, skills: ["browser-qa", "qa-only", "recordly"] },
  { re: /which workflow|how should we build|skill set/, skills: ["adaptive-workflow"] },
  { re: /requirement|checklist|scope/, skills: ["requirements-manager"] },
  { re: /acceptance|did it pass|verify the work/, skills: ["acceptance-review", "task-supervisor"] },
  { re: /compact|handoff|context full|context limit/, skills: ["compact-custome", "compact"] },
  { re: /\bhooks?\b/, skills: ["create-hook"] },
  { re: /new skill|write a skill|skill\.md/, skills: ["create-skill", "find-skills"] },
  { re: /find a skill|is there a skill/, skills: ["find-skills"] },
  { re: /worktree|isolate the branch/, skills: ["orca-cli"] },
];

function hasWord(text, word) {
  if (!word) return false;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`).test(text);
}

function selectSkillsForTask(task, alreadyNames) {
  const text = (task || "").toLowerCase();
  const words = [...new Set(text.split(/[^a-z0-9+#.-]+/).filter((w) => w.length > 3 && !SKILL_BOILERPLATE.has(w)))];
  const byName = new Map(scanSkills().map((sk) => [sk.name, sk]));
  const partFans = new Map();
  for (const name of byName.keys()) {
    for (const part of name.toLowerCase().split(/[^a-z0-9]+/)) {
      if (part.length < 4) continue;
      partFans.set(part, (partFans.get(part) || 0) + 1);
    }
  }
  const hits = [];
  const seen = new Set(alreadyNames);

  function add(name, score, because) {
    if (!name || seen.has(name) || name === "bob") return;
    if (/ponytail|firecrawl/i.test(name) && !/ponytail|firecrawl/.test(text)) return;
    const sk = byName.get(name);
    if (!sk) return;
    if (/stub — install/i.test(sk.description || "")) return;
    seen.add(name);
    hits.push({ skill: sk.name, path: sk.path, combo: "task", score, because });
  }

  for (const intent of TASK_SKILL_INTENTS) {
    if (intent.re.test(text)) {
      for (const name of intent.skills) add(name, 8, "task intent");
    }
  }

  for (const sk of byName.values()) {
    if (seen.has(sk.name) || sk.name === "bob") continue;
    if (/ponytail|firecrawl/i.test(sk.name) && !/ponytail|firecrawl/.test(text)) continue;
    if (/stub — install/i.test(sk.description || "")) continue;
    const name = sk.name.toLowerCase();
    const desc = (sk.description || "").toLowerCase();
    let score = 0;
    const reasons = [];
    if (hasWord(text, name) || hasWord(text, name.replace(/-/g, " "))) {
      score += 10;
      reasons.push("name");
    }
    for (const part of name.split(/[^a-z0-9]+/)) {
      if (part.length > 3 && words.includes(part) && (partFans.get(part) || 0) < 3) {
        score += 6;
        reasons.push(part);
      }
    }
    let descHits = 0;
    for (const w of words) {
      if (hasWord(desc, w)) descHits += 1;
    }
    if (descHits >= 2) {
      score += descHits;
      reasons.push(`${descHits} description words`);
    }
    if (score >= 6) add(sk.name, score, reasons.slice(0, 3).join(", ") || "description");
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, 6);
}

function findCavemanSkill() {
  const direct = [
    join(homedir(), ".cursor", "skills", "caveman", "SKILL.md"),
    join(homedir(), ".agents", "skills", "caveman", "SKILL.md"),
    join(PACK_ROOT, "caveman", "SKILL.md"),
  ];
  for (const p of direct) {
    if (existsSync(p)) return p;
  }
  const cache = join(homedir(), ".cursor", "plugins", "cache", "caveman");
  if (!existsSync(cache)) return null;
  const queue = [cache];
  const seenDirs = new Set();
  while (queue.length) {
    const dir = queue.pop();
    if (seenDirs.has(dir)) continue;
    seenDirs.add(dir);
    if (seenDirs.size > 40) break;
    let entries = [];
    try {
      entries = readdirSync(dir);
    } catch {
      continue;
    }
    const hit = join(dir, "skills", "caveman", "SKILL.md");
    if (existsSync(hit)) return hit;
    for (const ent of entries) {
      if (ent === "skills" || ent.startsWith(".")) continue;
      const next = join(dir, ent);
      queue.push(next);
    }
  }
  return null;
}

export function route(task, opts = {}) {
  const manifest = loadOrBuildManifest(!!opts.refresh);
  const recipe = pickRecipe(task, manifest, opts.depth);
  const comboMap = Object.fromEntries(manifest.combos.map((c) => [c.id, c]));
  const selectedCombos = (recipe.combos || []).map((id) => comboMap[id]).filter(Boolean);

  const steps = [];
  const skillsToRead = [];
  const mcpToUse = [];
  const cliToUse = [];
  const ensure = [];
  const gaps = [];

  // Always memory-first
  steps.push({
    order: 1,
    action: "memory_first",
    detail:
      "REQUIRED. Call mnemosyne_recall with the project prefix before opening files. Then SESSION_HANDOFF and REQUIREMENTS. Do not wait for the user to name Mnemosyne. Do NOT Read full DEVELOPMENT_LOG.",
  });
  steps.push({
    order: 2,
    action: "code_map",
    detail:
      "REQUIRED on any code, UI, repo, or bug task. Call graft (ask or find_code) for a crux before opening whole files. Do not wait for the user to name Graft. Max 80 lines per Read.",
  });
  steps.push({
    order: 3,
    action: "virtualize",
    detail:
      "REQUIRED when a command, log, or file would be long. Prefix the shell with rtk, or use context-mode. If the reply would be long, read caveman and compress. Do not wait for the user to name rtk or caveman. Max Read 80 lines.",
  });

  let order = 4;
  for (const combo of selectedCombos) {
    for (const dr of combo.driversResolved || []) {
      if (dr.available) {
        for (const v of dr.via) {
          if (v.type === "skill") skillsToRead.push({ skill: v.ref, path: v.path, combo: combo.id });
          if (v.type === "mcp") mcpToUse.push({ server: v.ref, combo: combo.id, driver: dr.name });
          if (v.type === "cli") cliToUse.push({ bin: v.ref, combo: combo.id, driver: dr.name });
        }
      } else {
        const meta = manifest.drivers[dr.name];
        if (meta?.ensure) ensure.push(meta.ensure);
        else gaps.push({ driver: dr.name, combo: combo.id });
      }
    }
    steps.push({
      order: order++,
      action: "combo",
      combo: combo.id,
      name: combo.name,
      invariant: combo.invariant,
      ready: `${combo.readyCount}/${combo.driverCount}`,
    });
  }

  if (gaps.length) {
    steps.push({
      order: order++,
      action: "find_skills",
      detail: `Capability gaps: ${gaps.map((g) => g.driver).join(", ")}. Read find-skills SKILL and discover/install; then bob refresh.`,
    });
  }
  for (const e of [...new Set(ensure)]) {
    steps.push({
      order: order++,
      action: "ensure",
      detail: `bob-ensure ${e}`,
    });
  }

  steps.push({
    order: order++,
    action: "host_pack",
    detail:
      "Return to host only: recipe id, combo invariants, memory hits, graft spans (≤8 lines), and surgical FIX orders. No raw log dumps.",
  });

  // dedupe skills
  const seen = new Set();
  const skillsUnique = [];
  for (const s of skillsToRead) {
    if (seen.has(s.skill)) continue;
    seen.add(s.skill);
    skillsUnique.push(s);
  }

  const mcpServers = [...new Map(mcpToUse.map((m) => [m.server, m])).values()];
  const cliBins = [...new Map(cliToUse.map((c) => [c.bin, c])).values()];
  const required = [];
  if (mcpServers.some((m) => m.server === "mnemosyne" || m.driver === "mnemosyne")) {
    required.push({
      id: "mnemosyne",
      when: "always",
      action: "Call mnemosyne_recall with the project prefix before reading files.",
    });
  }
  if (mcpServers.some((m) => m.server === "graft" || m.driver === "graft") || cliBins.some((c) => c.bin === "graft")) {
    required.push({
      id: "graft",
      when: "task touches code, UI, a repo, or a bug",
      action: "Call graft ask or find_code and use the crux. Do not open whole files for orientation.",
    });
  }
  if (cliBins.some((c) => c.bin === "rtk")) {
    required.push({
      id: "rtk",
      when: "a shell command, build, or log would print more than a short tail",
      action: "Run it through rtk. Do not paste the raw log.",
    });
  }
  if (mcpServers.some((m) => m.server === "context-mode" || m.driver === "context-mode")) {
    required.push({
      id: "context-mode",
      when: "a file or tool output is large",
      action: "Use ctx_execute_file or ctx_search instead of reading the whole file.",
    });
  }
  for (const extra of selectSkillsForTask(task, seen)) {
    skillsUnique.push(extra);
    required.push({
      id: extra.skill,
      when: "this task",
      action: `Read ${extra.path} and follow it. The user did not have to name this skill. (${extra.because})`,
      path: extra.path,
    });
  }

  const cavemanPath = findCavemanSkill();
  if (cavemanPath && !skillsUnique.some((s) => s.skill === "caveman")) {
    required.push({
      id: "caveman",
      when: "the reply, a log, or a file dump would be long",
      action: "Read the caveman skill and compress that output. Do not wait for the user to name it. Leave short answers in normal prose.",
      path: cavemanPath,
    });
  }

  return {
    task: task || "",
    recipe: { id: recipe.id, depth: recipe.depth, combos: recipe.combos },
    combos: selectedCombos.map((c) => ({
      id: c.id,
      name: c.name,
      ready: `${c.readyCount}/${c.driverCount}`,
      invariant: c.invariant,
    })),
    steps,
    invoke: {
      skills: skillsUnique,
      mcp: mcpServers,
      cli: cliBins,
      required,
      ensure: [...new Set(ensure)],
      gaps,
    },
    stats: manifest.stats,
    manifestPath: MANIFEST_PATH,
    diet: {
      memoryBeforeRead: true,
      maxReadLines: 80,
      forbidFullDevLog: true,
      prefer: ["mnemosyne", "graft", "context-mode", "rtk"],
    },
    router: "keyword",
    confidence: null,
    planPath: null,
  };
}

export function printRouteHuman(plan) {
  console.log(`Bob route → ${plan.recipe.id} (${plan.recipe.depth})`);
  console.log(`Combos: ${plan.combos.map((c) => `${c.id}:${c.name}[${c.ready}]`).join(" · ")}`);
  console.log("");
  console.log("Execute in order:");
  for (const s of plan.steps) {
    if (s.action === "combo") console.log(`  ${s.order}. [${s.combo}] ${s.name} (${s.ready}) — ${s.invariant}`);
    else console.log(`  ${s.order}. ${s.action}: ${s.detail || ""}`);
  }
  console.log("");
  if (plan.invoke.skills.length) {
    console.log("Skills to read (only these, not the whole catalog):");
    for (const s of plan.invoke.skills.slice(0, 12)) {
      console.log(`  - ${s.skill}  (${s.path})${s.because ? " — " + s.because : ""}`);
    }
    if (plan.invoke.skills.length > 12) console.log(`  … +${plan.invoke.skills.length - 12} more`);
  }
  if (plan.invoke.required?.length) {
    console.log("Required without being named:");
    for (const r of plan.invoke.required) console.log(`  - ${r.id} [${r.when}] ${r.action}`);
  }
  if (plan.invoke.mcp.length) {
    console.log("MCP:");
    for (const m of plan.invoke.mcp) console.log(`  - ${m.server} (${m.driver})`);
  }
  if (plan.invoke.ensure.length) console.log("Ensure:", plan.invoke.ensure.join(", "));
  if (plan.invoke.gaps.length) {
    console.log("Gaps (find-skills):", plan.invoke.gaps.map((g) => g.driver).join(", "));
  }
  console.log(`\nManifest: ${plan.manifestPath}`);
  console.log(`Installed: ${plan.stats.skills} skills, ${plan.stats.mcp} MCP, drivers ${plan.stats.driversAvailable}/${plan.stats.drivers}`);
}

export function cmdRefresh() {
  const m = buildManifest();
  console.log(
    `Refreshed ${MANIFEST_PATH}\n  skills=${m.stats.skills} mcp=${m.stats.mcp} drivers=${m.stats.driversAvailable}/${m.stats.drivers} unassigned=${m.stats.unassigned}`
  );
  if (m.unassigned.length) {
    console.log("Unassigned skills (suggested combo):");
    for (const u of m.unassigned.slice(0, 20)) {
      console.log(`  - ${u.name} → ${u.suggestedCombo || "?"}`);
    }
    if (m.unassigned.length > 20) console.log(`  … +${m.unassigned.length - 20} more`);
  }
}

export function cmdDoctor(opts = {}) {
  const pack = loadJson(PACK_PATH) || {};
  const manifest = loadOrBuildManifest(false);
  const checks = [];
  const warns = [];

  const bobSkill = join(homedir(), ".cursor", "skills", "bob", "SKILL.md");
  checks.push({ id: "cursor-bob-skill", ok: existsSync(bobSkill), detail: bobSkill });

  checks.push({ id: "consent", ok: existsSync(CONSENT_PATH), detail: CONSENT_PATH });
  checks.push({ id: "pack-root", ok: existsSync(PACK_ROOT), detail: PACK_ROOT });

  const shipTier = pack.shipTier || "1";
  checks.push({ id: "ship-tier", ok: true, detail: `declared ${shipTier}` });

  for (const id of pack.minimumViable || []) {
    if (id === "bob") continue;
    if (["graft", "context-mode", "rtk", "mnemosyne", "oxlint"].includes(id)) {
      const d = manifest.drivers?.[id];
      checks.push({
        id: `driver:${id}`,
        ok: !!(d && d.available),
        detail: d?.via?.map((v) => v.type + ":" + v.ref).join(",") || "missing",
      });
      continue;
    }
    const skillPath = join(PACK_ROOT, id, "SKILL.md");
    const stub = existsSync(skillPath) && /Stub — install/i.test(readFileSync(skillPath, "utf8"));
    checks.push({
      id: `pack:${id}`,
      ok: existsSync(skillPath) && !stub,
      detail: stub ? "stub-only" : skillPath,
    });
  }

  // Tier 1.5 — high-leverage CLIs (hard fail when shipTier >= 1.5)
  const tier15 = pack.tier15 || ["rtk", "oxlint"];
  const require15 = parseFloat(shipTier) >= 1.5;
  for (const id of tier15) {
    const d = manifest.drivers?.[id];
    const ok = !!(d && d.available) || !!which(id);
    const row = {
      id: `tier1.5:${id}`,
      ok,
      detail: ok ? d?.via?.map((v) => v.type + ":" + v.ref).join(",") || `cli:${id}` : "missing — bob-ensure " + id,
    };
    if (require15) checks.push(row);
    else if (!ok) warns.push(row);
  }

  const mcpPath = join(homedir(), ".cursor", "mcp.json");
  const mcp = loadJson(mcpPath) || {};
  const servers = Object.keys(mcp.mcpServers || mcp).filter((k) => !k.startsWith("_"));
  for (const need of ["graft", "context-mode"]) {
    const hit = servers.some((s) => s === need || s.includes(need));
    checks.push({ id: `mcp:${need}`, ok: hit, detail: hit ? "wired" : `add from mcp-config.example.json → ${mcpPath}` });
  }

  try {
    const plan = route("bob cold-start doctor audit", { refresh: false });
    const planOk = plan.invoke.skills.some((s) => String(s.path || "").includes(".bob/skills"));
    checks.push({
      id: "route-uses-pack",
      ok: planOk,
      detail: plan.recipe.id + " skills=" + plan.invoke.skills.length,
    });
  } catch (e) {
    checks.push({ id: "route-uses-pack", ok: false, detail: String(e.message || e) });
  }

  // Brain prefer-available (warn); --full requires brain for Full Bob badge
  {
    const engine = [
      join(NEEDLE_ROOT, "needle"),
      join(NEEDLE_ROOT, "bin", "needle"),
    ].find((c) => existsSync(c));
    const weights = [
      join(NEEDLE_ROOT, "needle3.cact"),
      join(NEEDLE_ROOT, "model.cact"),
    ].find((c) => existsSync(c));
    const toolsOk = existsSync(NEEDLE_TOOLS);
    const brainOk = !!(engine && weights);
    const detail = brainOk
      ? `engine+weights under ${NEEDLE_ROOT}`
      : `missing under ${NEEDLE_ROOT} — keyword router (bob install-brain)`;
    if (opts.full) {
      checks.push({ id: "brain:full", ok: brainOk, detail });
    } else if (!brainOk) {
      warns.push({ id: "brain", ok: false, detail });
    } else {
      checks.push({ id: "brain", ok: true, detail: toolsOk ? detail + " + tools.json" : detail });
    }
  }

  // Tier 2 soft warns
  for (const id of ["mnemosyne"]) {
    const d = manifest.drivers?.[id];
    if (!(d && d.available)) {
      warns.push({ id: `tier2:${id}`, ok: false, detail: "optional — install separately for Memory Bus" });
    }
  }

  const failed = checks.filter((c) => !c.ok);
  console.log(`Bob doctor — ship tier ${shipTier}\n`);
  for (const c of checks) {
    console.log(`  [${c.ok ? "ok" : "FAIL"}] ${c.id} — ${c.detail}`);
  }
  if (warns.length) {
    console.log("\nWarnings (tier 2+ not required for ship):");
    for (const w of warns) console.log(`  [warn] ${w.id} — ${w.detail}`);
  }
  console.log("");
  if (failed.length) {
    console.log(`Failed ${failed.length}/${checks.length}. Fix: bob install && bob merge-mcp (then restart Cursor MCP).`);
    process.exitCode = 1;
  } else {
    const fullBob = !warns.some((w) => w.id === "brain") && checks.every((c) => c.id !== "brain:full" || c.ok);
    const badge = opts.full && fullBob ? " Full Bob badge: yes." : opts.full ? "" : (fullBob ? " (Brain available — Full Bob)" : " (Brain optional — keyword OK)");
    console.log(`All ${checks.length} checks passed. Tier ${shipTier} cold-start is ready.${badge}`);
  }
  return { checks, failed, warns };
}

export function mergeMcpExample() {
  const examplePath = join(REPO_ROOT, "mcp-config.example.json");
  const example = loadJson(examplePath);
  if (!example?.mcpServers) throw new Error("No mcp-config.example.json");

  let graftCli = which("graft");
  let graftJs = null;
  try {
    const root = execSync("npm root -g", { encoding: "utf8" }).trim();
    const cand = join(root, "@nanonets/graft/dist/cli.js");
    if (existsSync(cand)) graftJs = cand;
  } catch {
    /* ignore */
  }

  const targetPath = join(homedir(), ".cursor", "mcp.json");
  let target = loadJson(targetPath) || { mcpServers: {} };
  if (!target.mcpServers) target.mcpServers = {};

  const backup = targetPath + ".bob-bak." + Date.now();
  if (existsSync(targetPath)) {
    writeFileSync(backup, JSON.stringify(target, null, 2));
  }

  for (const [name, cfg] of Object.entries(example.mcpServers)) {
    if (name.startsWith("_")) continue;
    const next = { ...cfg };
    delete next.description;
    if (name === "graft" && graftJs) {
      next.command = "node";
      next.args = [graftJs, "mcp"];
    }
    if (name === "context-mode") {
      next.command = "npx";
      next.args = ["-y", "context-mode"];
    }
    // do not overwrite existing user server unless --force later
    if (!target.mcpServers[name]) {
      target.mcpServers[name] = next;
      console.log(`  + mcpServers.${name}`);
    } else {
      console.log(`  = mcpServers.${name} (kept existing)`);
    }
  }

  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, JSON.stringify(target, null, 2));
  console.log(`Wrote ${targetPath}`);
  if (existsSync(backup)) console.log(`Backup ${backup}`);
  console.log("Restart Cursor MCP servers (or reload window) for changes to apply.");
}

export function cmdStatus() {
  const m = loadOrBuildManifest(false);
  console.log(JSON.stringify(m.stats, null, 2));
  console.log("updated:", m.updated);
  console.log("unassigned:", m.unassigned.length);
}

export function cmdPlug(name) {
  const m = buildManifest();
  const hit =
    m.skills.find((s) => s.name === name || s.name.includes(name)) ||
    m.unassigned.find((u) => u.name === name || u.name.includes(name));
  if (!hit) {
    console.error(`No skill matching "${name}". Run: bob refresh && bob status`);
    console.error("Or discover with find-skills, install, then: bob refresh");
    process.exit(1);
  }
  const u = m.unassigned.find((x) => x.name === (hit.name || name));
  console.log(
    JSON.stringify(
      {
        skill: hit.name || name,
        path: hit.path,
        suggestedCombo: u?.suggestedCombo || null,
        next: u?.suggestedCombo
          ? `Add driver alias or combo membership for "${hit.name}" in registry/seed.json, then bob refresh`
          : `Classify manually in registry/seed.json (driverAliases + combos[].drivers), then bob refresh`,
        findSkills: "If missing capability: read find-skills SKILL.md, install, bob refresh",
      },
      null,
      2
    )
  );
}

