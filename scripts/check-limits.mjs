// Kotlin limits (docs/CONVENTIONS.md section 6, step 8).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const MAX_LINES = 300;
const SKIP = new Set(['build', 'node_modules', '.gradle']);

function kotlinFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : kotlinFiles(path);
    return entry.name.endsWith('.kt') ? [path] : [];
  });
}

function problemsIn(path) {
  const lines = readFileSync(path, 'utf8').replace(/\n$/, '').split('\n');
  const name = relative(process.cwd(), path).replaceAll('\\', '/');
  const inLogic = name.includes('/logic/') && !name.includes('/src/test/');
  const problems = lines.flatMap((line, index) => {
    const at = `${name}:${index + 1}`;
    if (line.includes('!!')) return [`${at} uses !!`];
    if (inLogic && /^\s*import\s+android/.test(line)) return [`${at} Android import in logic/`];
    return [];
  });
  if (lines.length > MAX_LINES) problems.push(`${name} has ${lines.length} lines`);
  return problems;
}

const root = join(process.cwd(), 'modules');
const problems = existsSync(root) ? kotlinFiles(root).flatMap(problemsIn) : [];
for (const problem of problems) process.stdout.write(`${problem}\n`);
process.exitCode = problems.length > 0 ? 1 : 0;
