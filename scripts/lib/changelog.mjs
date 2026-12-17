// CHANGELOG.md in Keep a Changelog layout: `## [Unreleased]` on top, one
// `## [x.y.z] - date` section per stable release, link definitions at the end.
//
// Prereleases never get a section of their own. Their notes are whatever sits
// under Unreleased, and the stable release folds all of it into one section.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isPrerelease } from "./version.mjs";

export const CHANGELOG_FILE = "CHANGELOG.md";
export const CHANGELOG_FIX_LABEL = "changelog-fix";
export const CHANGELOG_CATEGORIES = [
  "### 🚀 Feature",
  "### ✨ Optimization",
  "### 🩹 Fixed",
  "### 🔐 Security",
  "### 🔄 Changed",
];
const HEADING = /^## \[([^\]]+)\].*$/gm;
// Where a section ends: the next section, or the link definitions at the end.
const SECTION_END = /^(?:## \[|\[[^\]]+\]:\s)/m;
const TRAILING_LINKS = /\(\s*\[[^\]]+\]\(https?:\/\/[^\s)]+\)(?:\s*,\s*\[[^\]]+\]\(https?:\/\/[^\s)]+\))*\s*\)$/;

const headings = (text) => [...text.matchAll(HEADING)];

/** Trimmed text under `## [name]`, or null when there is no such section. */
export function sectionBody(text, name) {
  const heading = headings(text).find((match) => match[1] === name);
  if (!heading) return null;
  const rest = text.slice(heading.index + heading[0].length);
  const end = rest.search(SECTION_END);
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}

/** A section counts as written once it holds at least one list item. */
export const hasEntries = (body) =>
  body !== null && /^\s*[-*] \S/m.test(body.replace(/<!--[\s\S]*?-->/g, ""));

/** Fold Unreleased into a dated section for `version` and refresh the links. */
export function stampRelease(text, version, date, repoUrl) {
  if (isPrerelease(version)) throw new Error("Prereleases do not generate a changelog section");
  if (!hasEntries(sectionBody(text, "Unreleased"))) {
    throw new Error("CHANGELOG.md has no entries under [Unreleased]; write the release notes first (or skip with --no-changelog)");
  }
  if (sectionBody(text, version) !== null) {
    throw new Error(`CHANGELOG.md already has a [${version}] section`);
  }

  const stamped = text.replace(/^## \[Unreleased\].*$/m, `## [Unreleased]\n\n## [${version}] - ${date}`);
  const previous = headings(stamped)
    .map((match) => match[1])
    .filter((name) => /^\d+\.\d+\.\d+$/.test(name))
    .find((name) => name !== version);
  const links =
    `[Unreleased]: ${repoUrl}/compare/v${version}...HEAD\n` +
    `[${version}]: ${previous ? `${repoUrl}/compare/v${previous}...v${version}` : `${repoUrl}/releases/tag/v${version}`}`;
  return /^\[Unreleased\]:.*$/m.test(stamped)
    ? stamped.replace(/^\[Unreleased\]:.*$/m, links)
    : `${stamped.replace(/\n*$/, "")}\n\n${links}\n`;
}

/** Format problems within a single changelog section body. */
export function sectionFormatProblems(body, name) {
  const problems = [];
  const cleaned = body.replace(/<!--[\s\S]*?-->/g, "");
  let lastCategoryIndex = -1;
  const seenCategories = new Set();

  for (const rawLine of cleaned.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("### ")) {
      const idx = CHANGELOG_CATEGORIES.indexOf(line);
      if (idx < 0) {
        problems.push(
          `CHANGELOG.md [${name}] has an unsupported category heading "${line}" (allowed: ${CHANGELOG_CATEGORIES.join(", ")})`,
        );
        continue;
      }
      if (seenCategories.has(line)) {
        problems.push(`CHANGELOG.md [${name}] has a duplicate category heading "${line}"`);
        continue;
      }
      if (idx < lastCategoryIndex) {
        problems.push(
          `CHANGELOG.md [${name}] category heading "${line}" is out of order (must follow ${CHANGELOG_CATEGORIES.join(" → ")})`,
        );
      }
      seenCategories.add(line);
      lastCategoryIndex = idx;
      continue;
    }

    if (/^[-*] \S/.test(line)) {
      const content = line.slice(2).trim();
      const preview = content.length > 60 ? `${content.slice(0, 60)}...` : content;
      const splitIdx = content.indexOf(" / ");
      if (splitIdx <= 0 || !content.slice(splitIdx + 3).trim()) {
        problems.push(`CHANGELOG.md [${name}] entry is missing the bilingual " / " separator (Portuguese / English): "${preview}"`);
      }
      if (!TRAILING_LINKS.test(content)) {
        problems.push(
          `CHANGELOG.md [${name}] entry must end with a full Markdown PR / issue link such as ([#123](https://...)): "${preview}"`,
        );
      }
    }
  }

  return problems;
}

/** Reasons this version cannot be released from the current changelog. */
export function releaseProblems(text, version) {
  const name = isPrerelease(version) ? "Unreleased" : version;
  const body = sectionBody(text, name);
  if (!hasEntries(body)) {
    return [`CHANGELOG.md [${name}] section has no entries (list items starting with "- ")`];
  }
  return sectionFormatProblems(body, name);
}

/**
 * Policy check for pull requests: regular PRs must not edit CHANGELOG.md.
 * Release PRs and PRs carrying the `changelog-fix` label are allowed.
 */
export function checkChangelogPrPolicy({ files, isRelease = false, labels = [] }) {
  if (!files.includes(CHANGELOG_FILE)) {
    return { allowed: true, reason: "CHANGELOG.md unchanged" };
  }
  if (isRelease) {
    return { allowed: true, reason: "Release PR may update CHANGELOG.md" };
  }
  if (labels.some((label) => String(label).toLowerCase() === CHANGELOG_FIX_LABEL)) {
    return { allowed: true, reason: `Exempted by "${CHANGELOG_FIX_LABEL}" label` };
  }
  return {
    allowed: false,
    reason:
      `Regular pull requests must not edit ${CHANGELOG_FILE}. Release notes are compiled during the release PR from merged PRs since the last tag. ` +
      `(Add the "${CHANGELOG_FIX_LABEL}" label only for standalone historical changelog fixes.)\n` +
      `Pull requests comuns não devem editar ${CHANGELOG_FILE}. As notas de versão são compiladas no PR de release a partir dos PRs mesclados desde a última tag. (Use o rótulo "${CHANGELOG_FIX_LABEL}" apenas para correções históricas isoladas do changelog.)`,
  };
}

const PRERELEASE_NOTICE =
  "> **Versão preliminar / Prerelease**: ainda em desenvolvimento, incompleta e sem verificação completa com provedores de e-mail reais. Não use como seu único fluxo de e-mail. / still in development, incomplete, and not fully verified against real mail providers. Do not use it as your only mailbox workflow.";

/** The GitHub Release body for `version`. */
export function releaseNotes(dir, version) {
  const text = readFileSync(resolve(dir, CHANGELOG_FILE), "utf8");
  const prerelease = isPrerelease(version);
  const problems = releaseProblems(text, version);
  if (problems.length) throw new Error(problems.join("\n"));

  const parts = [];
  if (prerelease) parts.push(PRERELEASE_NOTICE);
  parts.push(sectionBody(text, prerelease ? "Unreleased" : version));
  const link = new RegExp(`^\\[${version.replace(/\./g, "\\.")}\\]:\\s+(\\S+)`, "m").exec(text)?.[1];
  if (link && link.includes("/compare/")) parts.push(`**Changelog completo / Full changelog**: ${link}`);

  const footer = resolve(dir, ".github/release-install-notes.md");
  if (existsSync(footer)) parts.push(`---\n\n${readFileSync(footer, "utf8").trim()}`);
  return `${parts.join("\n\n")}\n`;
}
