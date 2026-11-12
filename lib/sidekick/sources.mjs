// Enumerate skills (active, Bob pack, vaults) and split them into chunks.
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const H = homedir();

export function skillRoots(cwd = process.cwd()) {
  const roots = [
    { dir: join(H, ".claude", "skills"), kind: "active" },
    { dir: join(H, ".bob", "skills"), kind: "bob-pack" },
    { dir: join(H, ".agents", "skills"), kind: "agents" },
    { dir: join(H, ".claude", "skills-vault"), kind: "vault" },
  ];
  let d = cwd;
  for (let i = 0; i < 6; i++) {
    for (const [sub, kind] of [["skills", "project"], ["skills-vault", "project-vault"]]) {
      const p = join(d, ".claude", sub);
      if (existsSync(p)) roots.push({ dir: p, kind });
    }
    const up = join(d, "..");
    if (up === d) break;
    d = up;
  }
  return roots;
}

function parseFrontmatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  const fm = {};
  if (m) {
    const lines = m[1].split("\n");
    let key = null;
    for (const ln of lines) {
      const kv = ln.match(/^([A-Za-z_-]+):\s*(.*)$/);
      if (kv) { key = kv[1]; fm[key] = kv[2].replace(/^["'>|-]\s*/, "").trim(); }
      else if (key && /^\s+/.test(ln)) fm[key] += " " + ln.trim();
    }
  }
  return { fm, body: m ? src.slice(m[0].length) : src };
}

function splitBody(body, max = 1400) {
  const parts = body.split(/\n(?=#{1,3} )/);
  const out = [];
  for (const p of parts) {
    const t = p.trim();
    if (!t) continue;
    if (t.length <= max) out.push(t);
    else for (let i = 0; i < t.length; i += max) out.push(t.slice(i, i + max));
  }
  return out;
}

export function loadSkillChunks(cwd) {
  const seen = new Set();
  const chunks = [];
  for (const { dir, kind } of skillRoots(cwd)) {
    let names = [];
    try { names = readdirSync(dir); } catch { continue; }
    for (const name of names) {
      const file = join(dir, name, "SKILL.md");
      let src;
      try { if (!statSync(join(dir, name)).isDirectory()) continue; src = readFileSync(file, "utf8"); } catch { continue; }
      const { fm, body } = parseFrontmatter(src);
      const skill = fm.name || name;
      const key = skill + "|" + kind;
      if (seen.has(skill)) continue;
      seen.add(skill);
      chunks.push({ skill, kind, file, section: "description", text: `${skill.replace(/[-_]/g, " ")} ${fm.description || ""}`, desc: fm.description || "" });
      for (const t of splitBody(body)) {
        chunks.push({ skill, kind, file, section: t.split("\n")[0].slice(0, 80), text: t });
      }
    }
  }
  return chunks;
}
