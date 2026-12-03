// Shared facts about the skin checkout, used by the build, the dev proxy and the updater agent.
//   node lib/skin-config.mjs rev     prints the skin's revision (a hash of skin/*)
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readVersion } from "./changelog.mjs";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// The updater agent listens on the first of these that is free, on 127.0.0.1 only (another app may
// hold one). The page tries them in order. Keep in step with $script:AgentPorts in lib/windows.ps1.
export const AGENT_PORTS = [47391, 46127, 48213];

// Revision of what would be applied: a hash of the skin files and VERSION, so local edits count
// as much as pulled commits. Applied pages carry the revision they were built from.
export const skinRev = (root = ROOT) => {
  const hash = createHash("sha256");
  for (const file of ["skin/fonts.css", "skin/codex.css", "skin/codex.js", "VERSION"]) {
    hash.update(readFileSync(join(root, file)));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 12);
};

// Shared secret between the page and the agent, so other local pages can't drive the agent.
export const agentToken = (root = ROOT) => {
  const file = join(root, ".agent-token");
  if (!existsSync(file)) writeFileSync(file, randomBytes(24).toString("hex") + "\n", { mode: 0o600 });
  return readFileSync(file, "utf8").trim();
};

// Lets the page and a second agent recognize this checkout's agent (GET /ping?id=…) without sending
// the token to whatever else may hold the port.
export const agentId = (root = ROOT) => createHash("sha256").update(agentToken(root)).digest("hex").slice(0, 32);

// What the page needs to know: <script> that runs before the skin's own script.
export const pageConfig = (root = ROOT) =>
  `<!-- codex-skin:rev ${skinRev(root)} -->\n<script id="codex-skin-config">window.__codexSkin = ${JSON.stringify({
    rev: skinRev(root),
    version: readVersion(root),
    agent: { ports: AGENT_PORTS, id: agentId(root), token: agentToken(root) },
  })};</script>\n`;

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "rev") {
  console.log(skinRev());
}
