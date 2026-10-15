import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = join(__dirname, "..");
export const BOB_HOME = join(homedir(), ".bob");
export const MANIFEST_PATH = join(BOB_HOME, "manifest.json");
export const PLAN_PATH = join(BOB_HOME, "current-plan.json");
export const SEED_PATH = join(REPO_ROOT, "registry", "seed.json");
export const PACK_PATH = join(REPO_ROOT, "registry", "skill-pack.json");
export const PACK_ROOT = join(BOB_HOME, "skills");
export const CONSENT_PATH = join(BOB_HOME, "CONSENT");
export const PACK_LOCK_PATH = join(BOB_HOME, "skill-pack.lock.json");
export const NEEDLE_ROOT = join(BOB_HOME, "needle");
export const NEEDLE_TOOLS = join(NEEDLE_ROOT, "tools.json");
export const NEEDLE_CATALOG = join(NEEDLE_ROOT, "catalog.json");
export const SKILL_ROOTS = [
  PACK_ROOT,
  join(homedir(), ".cursor", "skills"),
  join(homedir(), ".agents", "skills"),
  join(homedir(), ".claude", "skills"),
  join(homedir(), ".cursor", "skills-cursor"),
];
