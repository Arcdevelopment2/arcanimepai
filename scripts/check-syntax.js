import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

const ignored = new Set(["node_modules", ".git"]);
const files = [];
function walk(directory) {
  for (const entry of readdirSync(directory)) {
    if (ignored.has(entry)) continue;
    const fullPath = path.join(directory, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) walk(fullPath);
    else if (entry.endsWith(".js")) files.push(fullPath);
  }
}
walk(process.cwd());
let failures = 0;
for (const file of files) {
  try { execFileSync(process.execPath, ["--check", file], { stdio: "pipe" }); }
  catch (error) {
    failures += 1;
    process.stderr.write(`\n[syntax error] ${file}\n${error.stderr?.toString() || error.message}\n`);
  }
}
console.log(`Syntax check complete: ${files.length - failures}/${files.length} JavaScript files passed.`);
if (failures) process.exitCode = 1;
