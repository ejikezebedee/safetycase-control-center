import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const skipDirs = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "coverage",
  "logs",
  "data",
  "safetycase-data"
]);
const suspicious = [
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  /\b(?:api[_-]?key|secret|token|password)\s*=\s*['"]?[A-Za-z0-9_./+=-]{20,}/i,
  /\bsk-[A-Za-z0-9]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9_]{20,}/
];

async function files(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await files(full)));
    else out.push(full);
  }
  return out;
}

const findings: string[] = [];
for (const file of await files(process.cwd())) {
  const relative = path.relative(process.cwd(), file);
  if (relative === ".env.example" || /\.(png|jpg|jpeg|webp|gif|ico|lock)$/i.test(relative))
    continue;
  const info = await stat(file);
  if (info.size > 600_000) continue;
  const text = await readFile(file, "utf8").catch(() => "");
  text.split(/\r?\n/).forEach((line, index) => {
    if (suspicious.some((pattern) => pattern.test(line))) {
      findings.push(`${relative}:${index + 1}: redacted secret-like pattern`);
    }
  });
}

if (findings.length > 0) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log("Secret scan passed with no committed secret-like patterns.");
