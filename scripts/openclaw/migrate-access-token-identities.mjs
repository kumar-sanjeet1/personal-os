#!/usr/bin/env node

import { copyFile, readFile, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve(process.argv[2] || ".env.openclaw");
const backupPath = `${envPath}.before-explicit-agent-capabilities`;
const capabilities = ["task:create", "task:manage_all", "task:finalize_all", "goal:manage", "goal:plan"];
const authorizedAgents = new Set(["content-agent", "finance-agent", "claude-engineer", "engineering-agent"]);

function unquote(value) {
  const trimmed = String(value || "").trim();
  if ((trimmed.startsWith("'") && trimmed.endsWith("'")) || (trimmed.startsWith('"') && trimmed.endsWith('"'))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseLegacy(value) {
  return value.split(",").filter(Boolean).map((part) => {
    const [name, role = "read", token, userId, agentKey, capabilityList] = part.split(":").map((item) => item?.trim());
    return {
      name,
      role,
      token,
      ...(userId ? { userId } : {}),
      ...(agentKey ? { agentKey } : {}),
      ...(capabilityList ? { capabilities: capabilityList.split("+").filter(Boolean) } : {}),
    };
  });
}

const source = await readFile(envPath, "utf8");
const lines = source.split(/\r?\n/);
const tokenIndex = lines.findIndex((line) => line.startsWith("BRAIN_ACCESS_TOKENS="));
if (tokenIndex < 0) throw new Error("BRAIN_ACCESS_TOKENS is missing");

const raw = unquote(lines[tokenIndex].slice("BRAIN_ACCESS_TOKENS=".length));
const entries = raw.startsWith("[") ? JSON.parse(raw) : parseLegacy(raw);
const updated = entries.map((entry) => {
  const name = String(entry.name || entry.key || "");
  if (String(entry.role).toLowerCase() !== "agent" || !authorizedAgents.has(name.toLowerCase())) return entry;
  return { ...entry, agentKey: entry.agentKey || entry.agent_key || name, capabilities };
});

lines[tokenIndex] = `BRAIN_ACCESS_TOKENS='${JSON.stringify(updated)}'`;
const originIndex = lines.findIndex((line) => line.startsWith("BRAIN_ALLOWED_ORIGIN="));
const appUrlIndex = lines.findIndex((line) => line.startsWith("TRIPZOS_APP_URL="));
if (appUrlIndex < 0 && originIndex >= 0) {
  const appUrl = unquote(lines[originIndex].split("=", 2)[1]).split(",")[0].trim();
  lines.splice(originIndex + 1, 0, `TRIPZOS_APP_URL=${appUrl}`);
}

try {
  await copyFile(envPath, backupPath, constants.COPYFILE_EXCL);
} catch (error) {
  if (error?.code !== "EEXIST") throw error;
}
await writeFile(envPath, lines.join("\n"), { mode: 0o600 });

console.log(JSON.stringify({
  migrated: true,
  clients: updated.map((entry) => ({
    name: entry.name,
    role: entry.role,
    agentKey: entry.agentKey || entry.agent_key || null,
    capabilities: entry.capabilities || [],
  })),
  backup: backupPath,
}, null, 2));
