#!/usr/bin/env node
// Static checks for website/: local links and assets resolve, scripts parse, CNAME is set.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "website");
const errors = [];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const files = walk(root);
const refPattern = /(?:href|src)="([^"#]+)(?:#[^"]*)?"|url\(["']?([^"')]+)["']?\)/g;

for (const file of files.filter((f) => /\.(html|css)$/.test(f))) {
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(refPattern)) {
    const ref = (match[1] ?? match[2]).split("?")[0];
    if (/^(https?:|mailto:|data:|\/\/)/.test(ref) || ref === "") continue;
    const target = ref.startsWith("/") ? join(root, ref) : join(dirname(file), ref);
    const candidate = existsSync(target) && statSync(target).isDirectory() ? join(target, "index.html") : target;
    if (!existsSync(candidate) && !existsSync(`${candidate}.html`)) errors.push(`${relative(root, file)}: missing ${ref}`);
  }
  if (file.endsWith(".html") && !/<html lang="[a-z-]+"/i.test(text)) {
    errors.push(`${relative(root, file)}: <html> needs a lang attribute`);
  }
}

for (const file of files.filter((f) => f.endsWith(".js"))) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (error) {
    errors.push(`${relative(root, file)}: ${error.stderr.toString().trim()}`);
  }
}

const cname = join(root, "CNAME");
if (!existsSync(cname) || readFileSync(cname, "utf8").trim() !== "track2stem.synctune.it") {
  errors.push("CNAME must contain track2stem.synctune.it");
}

if (errors.length) {
  console.error(`Website check failed (${errors.length}):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`Website check passed: ${files.length} files.`);
