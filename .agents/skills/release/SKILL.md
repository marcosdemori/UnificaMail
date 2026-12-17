---
name: release
description: 'UnificaMail release workflow. Use when preparing or publishing a new version, compiling CHANGELOG from merged PRs since the last tag, or invoking /release; collects commits and PRs, drafts EN/PT-BR release notes, bumps versions, and tags the release.'
---

# UnificaMail Release Workflow

Regular PRs must not edit `CHANGELOG.md`. All user-facing release notes are compiled in the release PR.

## Steps

1. Sync `main` and verify CI is green:
   ```sh
   git switch main && git pull --ff-only origin main
   gh run list -R marcosdemori/UnificaMail --branch main --workflow ci.yml --limit 3
   ```
2. Collect changes since the previous tag:
   ```sh
   bun run release:collect
   ```
3. Choose the version bump (`patch`, `minor`, `major`, or prerelease `prepatch` / `preminor` / `premajor` / `pre` / `release`) and confirm with the user. Always update versions via `bun run version:bump` / `bun run version:set`.
4. Draft `## [Unreleased]` entries in `CHANGELOG.md` using the five categories in order (`### 🚀 Feature`, `### ✨ Optimization`, `### 🩹 Fixed`, `### 🔐 Security`, `### 🔄 Changed`), with English first and Portuguese (Brazil) second on the same line separated by ` / `, followed by the PR link.
5. Bump version, run checks (`bun run check && bun run rust:test`), open the release PR, merge, and push the `v<version>` tag to trigger `.github/workflows/release.yml`.
