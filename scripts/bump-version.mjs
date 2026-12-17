import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { CHANGELOG_FILE, stampRelease } from "./lib/changelog.mjs";
import {
  PRERELEASE_IDS,
  bumpVersion,
  checkVersions,
  compareVersions,
  isPrerelease,
  parseVersion,
  planVersionWrite,
  repoRoot,
  repositoryUrl,
} from "./lib/version.mjs";

const USAGE = `Usage:
  bun run version:bump <command> [${PRERELEASE_IDS.join("|")}] [options]
  bun run version:set <version> [options]

Commands (edits files only, does not commit or tag):
  major | minor | patch                Stable release bump: 0.1.0 -> 1.0.0 / 0.2.0 / 0.1.1
  premajor | preminor | prepatch <id>  Bump into prerelease: 0.1.0 -> 0.1.1-<id>.1
  pre [id]                             Increment prerelease number or advance id (alpha -> beta -> rc)
  release                              Drop prerelease suffix: 1.0.0-rc.2 -> 1.0.0
  set <version>                        Set exact version; requires --force if not higher than current

Options:
  --dry-run       Show planned changes without writing files
  --no-changelog  Do not edit CHANGELOG.md
  --force         Allow setting a version not higher than current`;

function fail(message) {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

const positional = [];
const options = new Set();
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith("--")) options.add(arg);
  else positional.push(arg);
}
for (const option of options) {
  if (!["--dry-run", "--no-changelog", "--force"].includes(option)) fail(`Unknown option: ${option}`);
}

const [command, argument, ...extra] = positional;
if (!command) fail("Missing command");
if (extra.length) fail(`Unexpected extra arguments: ${extra.join(" ")}`);

const current = checkVersions(repoRoot);
if (!current.ok) {
  fail(
    `Version mismatch across repository, fix first:\n${current.entries.map((e) => `  ${e.label}: ${e.version ?? "(missing)"}`).join("\n")}`,
  );
}

let next;
try {
  if (command === "set") {
    if (!argument) fail("set requires a version");
    parseVersion(argument);
    if (compareVersions(argument, current.version) <= 0 && !options.has("--force")) {
      fail(
        `${argument} is not higher than current version ${current.version}. ` +
          `Pass --force if you intentionally want to set or downgrade to this version`,
      );
    }
    next = argument;
  } else {
    next = bumpVersion(current.version, command, argument);
  }
} catch (error) {
  fail(error.message);
}

const tagged = spawnSync("git", ["tag", "--list", `v${next}`], { cwd: repoRoot, encoding: "utf8" });
if (tagged.status === 0 && tagged.stdout.trim()) {
  fail(`Tag v${next} already exists; version numbers cannot be reused`);
}

const files = planVersionWrite(repoRoot, next);
let changelog = "unchanged";
if (isPrerelease(next)) {
  changelog = "unchanged (prerelease uses [Unreleased])";
} else if (!options.has("--no-changelog")) {
  const now = new Date();
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0"))
    .join("-");
  try {
    const text = readFileSync(resolve(repoRoot, CHANGELOG_FILE), "utf8");
    files.set(CHANGELOG_FILE, stampRelease(text, next, date, repositoryUrl(repoRoot)));
    changelog = `[Unreleased] stamped as [${next}] - ${date}`;
  } catch (error) {
    fail(error.message);
  }
}

console.log(`${current.version} -> ${next}${options.has("--dry-run") ? " (dry run, not written)" : ""}`);
console.log(`Files: ${[...files.keys()].join(", ")}`);
console.log(`Changelog: ${changelog}`);
if (options.has("--dry-run")) process.exit(0);

for (const [file, text] of files) writeFileSync(resolve(repoRoot, file), text);
const after = checkVersions(repoRoot);
if (!after.ok || after.version !== next) {
  console.error("Post-write version verification failed; inspect with git diff");
  process.exit(1);
}
console.log(`
Next steps:
  git diff                                   Review changes
  bun run check && bun run rust:test         Verify locally
  git commit -am "chore(release): v${next}"  Commit, merge to main, then tag v${next}`);
