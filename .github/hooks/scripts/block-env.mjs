// PreToolUse hook: deny any agent tool call that could read a .env file (secrets).
// .env.example is allowed. Text being written into files (edit contents) is not inspected.
import { readFileSync } from "node:fs";

const CONTENT_KEYS = new Set([
  "content",
  "newString",
  "oldString",
  "explanation",
  "file_text",
  "new_str",
  "old_str",
  "insert_text",
  "description",
]);

const PATTERNS = [
  /(?<![\w.-])\.env(?!\.example\b)(?:\.[\w-]+)?(?![\w-])/i, // .env, .env.local, source/.env
  /(?<![\w-])\.en[?*[]/i, // shell globs like .en? or .en*
  /(?<![\w.-])\.e\*|\.\*env\b/i,
  /loadEnvFile|dotenv/i, // printing values loaded from .env
];

function strip(value) {
  if (Array.isArray(value)) return value.map(strip);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !CONTENT_KEYS.has(k))
        .map(([k, v]) => [k, strip(v)]),
    );
  }
  return value;
}

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  // Unparseable input: fail closed.
  deny("Blocked: hook could not read the tool request.");
}

const toolInput = input.tool_input ?? input.toolInput ?? {};
const haystack = JSON.stringify(strip(toolInput));

if (toolInput.includeIgnoredFiles === true) {
  deny("Blocked: searching ignored files could expose .env secrets.");
}
if (PATTERNS.some((p) => p.test(haystack))) {
  deny(
    "Blocked: .env files contain secrets and must not be read by the agent. Use .env.example instead.",
  );
}
process.exit(0);
