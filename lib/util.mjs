import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { execSync } from "node:child_process";

export function expandHome(p) {
  if (!p) return p;
  if (p.startsWith("~/")) return join(homedir(), p.slice(2));
  return p;
}

export function loadJson(path, fallback = null) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8"));
}

export function which(bin) {
  try {
    return execSync(`command -v ${bin}`, { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

export function shellQuote(s) {
  if (/^[a-zA-Z0-9_./:@=-]+$/.test(s)) return s;
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}

export function parseSkillFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return { name: null, description: "" };
  const block = m[1];
  const name = (block.match(/^name:\s*(.+)$/m) || [])[1]?.trim().replace(/^["']|["']$/g, "") || null;
  let description = "";
  const d1 = block.match(/^description:\s*>-?\s*\n((?:[ \t]+.+\n?)+)/m);
  const d2 = block.match(/^description:\s*["']?([^"'\n]+)/m);
  if (d1) description = d1[1].replace(/^[ \t]+/gm, "").trim();
  else if (d2) description = d2[1].trim();
  return { name, description };
}
