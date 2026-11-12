// bob brief: do the lookups the agent would otherwise be told to do, and return a short markdown brief.
import { spawn } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { homedir } from "node:os";
import { rankSkills, bestChunks } from "./retrieve.mjs";
import { buildBm25, scoreBm25 } from "./bm25.mjs";

const H = homedir();
const HANDOFF = join(H, ".claude", "workspace", "handoff");
const SECRET = /(sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|rzp_(live|test)_[A-Za-z0-9]+|Bearer\s+[A-Za-z0-9._-]{20,}|password\s*[:=]\s*\S+)/gi;
export const scrub = (s) => String(s || "").replace(SECRET, "[redacted]");

function run(cmd, args, { cwd, timeout = 4000 } = {}) {
  return new Promise((resolve) => {
    let out = "";
    const p = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "ignore"] });
    const t = setTimeout(() => { try { p.kill("SIGKILL"); } catch {} resolve(""); }, timeout);
    p.stdout.on("data", (d) => { out += d; });
    p.on("close", () => { clearTimeout(t); resolve(out); });
    p.on("error", () => { clearTimeout(t); resolve(""); });
  });
}

export function detectProject(prompt, cwd) {
  let names = [];
  try { names = readdirSync(HANDOFF).filter((f) => f.endsWith(".md") && f !== "INDEX.md").map((f) => f.slice(0, -3)); } catch {}
  const lc = prompt.toLowerCase();
  const fromCwd = names.find((n) => cwd.toLowerCase().split("/").includes(n));
  const fromPrompt = names.find((n) => new RegExp(`\\b${n}\\b`).test(lc));
  return fromPrompt || fromCwd || null;
}

function gitRoot(cwd) {
  let d = cwd;
  for (let i = 0; i < 8; i++) { if (existsSync(join(d, ".git"))) return d; const up = join(d, ".."); if (up === d) break; d = up; }
  return cwd;
}

function handoffText(project, maxLines = 12) {
  if (!project) return "";
  try { return readFileSync(join(HANDOFF, project + ".md"), "utf8").split("\n").filter((l) => l.trim()).slice(0, maxLines).join("\n"); } catch { return ""; }
}

let rulesIdx = null;
function rules(prompt, n = 2, min = 10) {
  if (!rulesIdx) {
    let lines = [];
    try {
      lines = readFileSync(join(H, ".claude", "CLAUDE.md"), "utf8").split("\n").filter((l) => /^\s*[-*] /.test(l) && l.length > 40);
    } catch {}
    rulesIdx = { lines, bm: buildBm25(lines.map((t) => ({ text: t }))) };
  }
  if (!rulesIdx.lines.length) return [];
  const sc = scoreBm25(rulesIdx.bm, prompt);
  return sc.map((s, i) => ({ s, l: rulesIdx.lines[i] })).filter((x) => x.s >= min).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.l.trim().slice(0, 260));
}

const cap = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export async function buildBrief(prompt, { cwd = process.cwd(), budgetChars = 2800, timings = null } = {}) {
  const t0 = Date.now();
  const project = detectProject(prompt, cwd);
  const root = gitRoot(cwd);
  const q = `${project || ""} ${prompt}`.trim();
  const [memRaw, codeRaw] = await Promise.all([
    run("mnemosyne", ["recall", q, "4", "--json"], { cwd }),
    run("graft", ["ask", prompt, root, "--no-refresh", "--json", "-n", "3"], { cwd: root }),
  ]);
  const parts = [];
  parts.push("[bob brief: retrieved by Bob, verify before relying]");
  if (project) {
    const h = handoffText(project);
    parts.push(`Project: ${project}` + (h ? `\n${cap(scrub(h), 900)}` : ""));
  }
  try {
    const j = JSON.parse(memRaw.slice(memRaw.indexOf("{")));
    const pref = project ? project + "/" : null;
    const good = (j.results || []).filter((r) => r.score >= 0.1 && !/^handoff index/.test(r.content) && (!pref || r.content.startsWith(pref))).slice(0, 3);
    if (good.length) parts.push("Memory:\n" + good.map((r) => `- ${cap(scrub(r.content), 340)}`).join("\n"));
  } catch {}
  try {
    const j = JSON.parse(codeRaw.slice(codeRaw.indexOf("{")));
    const hits = (j.hits || []).filter((h) => h.score >= 0.5).slice(0, 3);
    if (hits.length) parts.push("Code:\n" + hits.map((h) => `- ${h.pointer}  ${cap(h.title, 60)}`).join("\n"));
  } catch {}
  const sk = rankSkills(prompt, { cwd, top: 2, minScore: 10 });
  if (sk.length) {
    const lead = sk[0];
    const confident = lead.score >= 14 && (!sk[1] || sk[1].score < 0.85 * lead.score);
    if (confident) {
      const ch = bestChunks(prompt, lead.skill, { cwd, n: 2 });
      let s = `Skill: ${lead.skill} (${lead.kind}) ${lead.file}`;
      for (const c of ch) s += `\n  > ${cap(scrub(c.text).replace(/\n+/g, " "), 520)}`;
      parts.push(s);
    } else {
      parts.push("Possibly relevant skills (not loaded): " + sk.map((x) => `${x.skill} (${x.kind}) ${x.file}`).join("; "));
    }
  }
  const r = rules(prompt);
  if (r.length) parts.push("Rules that apply:\n" + r.join("\n"));
  let out = parts.join("\n\n");
  if (parts.length <= 1) out = "";
  if (out.length > budgetChars) out = out.slice(0, budgetChars - 1) + "…";
  if (timings) timings.ms = Date.now() - t0;
  return out;
}
