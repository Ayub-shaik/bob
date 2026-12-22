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

const SECRET = /(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|rzp_(live|test)_[A-Za-z0-9]+|\b\d{6,}:[A-Za-z0-9_-]{30,}|Bearer\s+[A-Za-z0-9._-]{20,}|password\s*[:=]\s*\S+)/gi;
export const scrub = (s) => String(s || "").replace(SECRET, "[redacted]");

/** Harness messages (task/agent notifications, resume banners) are not user tasks. */
export const isMachineMessage = (s) =>
  /^\s*(<(task-notification|agent-message|cross-session|system-reminder|local-command|command-)|\[SYSTEM NOTIFICATION|This session is being continued)/.test(String(s || ""));
