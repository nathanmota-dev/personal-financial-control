---
name: git-pr-conventions
description: Apply this repository's conventions when naming branches, writing commits, and drafting pull-request titles and English descriptions.
---

# Git, Commit, and Pull Request Conventions

Use this skill when creating or reviewing a branch name, commit message, pull-request title, or pull-request description for Personal Financial Control.

This skill defines naming and writing conventions. It does not by itself authorize creating commits, pushing branches, or opening pull requests. Perform those mutations only when the user explicitly asks for them.

## Repository conventions

The repository history establishes these patterns:

- Feature branches use `feat/<kebab-case-name>`; `feature/` is not the usual prefix.
- Commit subjects use Conventional Commits, mostly with lowercase types such as `feat`, `fix`, `chore`, `perf`, `docs`, `style`, `refactor`, and `revert`.
- Most work commit subjects use `type: subject`, such as `feat: forecast month end balance` and `fix: finish sync before shutdown`.
- Merged PR titles are historically mixed: some use `Feature - ...`, while others mirror a commit such as `feat: ...`. Use the normalized PR format below for new PRs.
- A `task/<kebab-case-name>` branch exists for a supporting task; use it only when the work does not have a more precise type.

## Branch names

Use this shape:

```text
<type>/<short-kebab-case-name>
```

Choose the prefix from the primary purpose of the work:

| Work | Branch prefix | Example |
| --- | --- | --- |
| New product capability | `feat/` | `feat/global-toast-service` |
| Bug correction | `fix/` | `fix/e2e-spec` |
| Maintenance, dependencies, or tooling | `chore/` | `chore/update-dependencies` |
| Internal restructuring | `refactor/` | `refactor/address-geocoding` |
| Performance improvement | `perf/` | `perf/public-workspace-layout` |
| Documentation | `docs/` | `docs/quality-gate` |
| Tests only | `test/` | `test/public-booking` |
| CI workflow changes | `ci/` | `ci/quality-gate` |

Keep the name lowercase, concise, and separated with hyphens. Describe the outcome or area, not a sentence. Use one branch for one coherent change. If the user asks to create the branch, use `git switch -c <branch-name>` after confirming the intended base; otherwise provide the proposed name without changing Git state.

## Commit messages

Use this shape:

```text
<type>: <imperative subject>
```

Rules:

- Write a single-line message in lowercase English, including acronyms such as `e2e` and `ui`. Omit the trailing period.
- Use at most six whitespace-separated words, including the type prefix. A hyphenated term counts as one word.
- Start with a concrete imperative verb such as `add`, `fix`, `update`, `extract`, `optimize`, `remove`, or `restore`.
- Keep one logical change per commit. Include the affected area in the subject when it clarifies the change. Use `type(scope): subject` only when the user explicitly asks for a scope. Keep that scope lowercase and count the whole prefix as one word.
- Do not use vague subjects such as `changes`, `adjustments`, or `updates` without saying what changed.

Use these types:

| Type | Use for |
| --- | --- |
| `feat` | A new user-visible capability or behavior |
| `fix` | A correction to incorrect behavior |
| `chore` | Dependencies, maintenance, generated files, or tooling |
| `refactor` | Internal restructuring without changing behavior |
| `perf` | A performance improvement |
| `docs` | Documentation-only changes |
| `style` | UI styling or formatting without behavior changes |
| `test` | Tests or test infrastructure without product changes |
| `ci` | Continuous-integration workflow changes |
| `revert` | Reverting an earlier change |

Examples aligned with this repository:

```text
feat: add global toast
fix: correct e2e spec
chore: update dependencies
refactor: extract address geocoding
perf: optimize workspace layout
docs: document quality gate
style: adjust gallery ui
feat: enhance calendar toolbar
revert: restore calendar layout
```

Before running `git commit`, review `git diff --cached` and check the exact message for the correct type, prefix, imperative wording, lowercase, length, and punctuation. Fix any deviation before committing. After committing, verify the saved message with `git log -1 --format=%B`.

## Pull-request titles

Use this shape for new PRs:

```text
<Kind> - <imperative summary>
```

The kind is written in English and title-cased, while the summary uses concise sentence case. Map the branch or primary commit type as follows:

| Commit/branch type | PR kind |
| --- | --- |
| `feat` | `Feature` |
| `fix` | `Fix` |
| `chore` | `Chore` |
| `refactor` | `Refactor` |
| `perf` | `Performance` |
| `docs` | `Docs` |
| `style` | `Style` |
| `test` | `Test` |
| `ci` | `CI` |
| `revert` | `Revert` |

Keep the summary imperative, specific, and free of a trailing period. Prefer one primary outcome per PR. Examples:

```text
Feature - Add global toast
Fix - Correct E2E spec
Chore - Update dependencies
Refactor - Extract address geocoding
Performance - Optimize workspace layout
```

## Pull-request descriptions

Write the description in English. Keep the content factual and use bullets for both the change summary and validation. Start from this template:

```markdown
## What was done

- <Completed change>
- <Completed change>

## Validation

- `<command>` — <passed, failed, or not run with a reason>
- `<command>` — <passed, failed, or not run with a reason>
```

Follow the validation order and scope in the root [AGENTS.md](../../../AGENTS.md). For changes to the front end, complete Agent Browser validation first and record the flows and edge cases exercised. When the task requires the quality gates, read [quality-gate-safe-delivery](../quality-gate-safe-delivery/SKILL.md) and follow the sequence in `AGENTS.md`.

List each command that was actually run, include its result, and inspect `reports/quality-gate.md` and `reports/performance.md`. Never mark a validation command as passed based only on expectation or a previous run. If a check was not run, say so explicitly instead of presenting the PR as fully validated.

## Working sequence

When preparing a change:

1. Inspect `git status --short --branch` and the diff before choosing a name or writing a summary.
2. Select the branch prefix from the primary purpose and use a concise kebab-case name.
3. Keep each commit atomic and apply the message checks in the commit section before and after committing.
4. Run the repository-required validation and record real results in the PR body.
5. Draft the PR title with the `Kind - Summary` format and the body with `What was done` and `Validation` sections.
6. Push or open the PR only when explicitly requested; do not claim that an external action happened if it was only drafted.
