# AGENTS.md

Instructions for every agent working on MoreCode, and the short version of
[`CONTRIBUTING.md`](CONTRIBUTING.md). Claude Code also reads [`CLAUDE.md`](CLAUDE.md). Read
[`docs/plan.md`](docs/plan.md) before your first change, then the architecture file for your area
(`docs/architecture/<area>.md`, once it exists).

- Plan artifact (mock, architecture, judge, data layout): https://claude.ai/artifact/UtG466Y5PtM44UnxbuDA7k
- Wave 2 tracker (the issue DAG, kept up to date by the orchestrator): https://claude.ai/artifact/31uZbHAhiSLnjjVFXyiXg4
- Milestone: **Wave 3 · Update**: the desktop app updates itself, on a Stable or Nightly channel, and
  `develop` gets nightly prereleases ([`docs/architecture/updates.md`](docs/architecture/updates.md)).
  It ships in `0.2.0`. Waves 1 (**Wave 1 · Solve**, tracker
  https://claude.ai/artifact/3JgyNU3k2BHN8k4E7K6AQv) and 2 (**Wave 2 · Learn**) are done, and
  `v0.1.0` is released.
- Hardening that only matters with several machines or users waits in the **Hardening** milestone:
  file such findings there instead of fixing them.

## Before you write any code

1. **Work only on the issue you were given.** It is labelled `status: ready` and every issue it is
   blocked by is closed. If a blocker is still open, stop and say so.
2. **Say you are on it:** set `status: in-progress` (`gh issue edit <n> --add-label "status: in-progress" --remove-label "status: ready"`)
   and comment which machine and model you are.
3. **Check the `agent:` tier.** If the work is harder than the tier says, stop and comment asking for
   a higher tier, with what you found.
4. **Read the issue's acceptance criteria.** They are the definition of done. Out of scope means out
   of scope.

## Which model works on which issue

| Label | Model | Effort |
|---|---|---|
| `agent: light` | GLM 5.3 Flash (`opencode-go/glm-5.3-flash`), or Claude Haiku 5.5 | default |
| `agent: standard` | DeepSeek V4.1 Flash (`opencode-go/deepseek-v4.1-flash`), or Claude Sonnet 5.5 | max for DeepSeek, default for Sonnet |
| `agent: deep` | Claude Opus 5.5 | high |

## Branches and pull requests

- `develop` is the default branch and where every PR goes. `main` holds released code and changes
  only through a PR from `release/X.Y.Z` or `hotfix/X.Y.Z` ([`docs/RELEASING.md`](docs/RELEASING.md)).
- Branch from `develop`: `feat/<issue>-<slug>`, `fix/<issue>-<slug>`, `docs/<slug>`, `chore/<slug>`,
  `refactor/<slug>`, `test/<slug>`, `ci/<slug>`, `build/<slug>`.
- Commits and the **PR title** are Conventional Commits. Scopes follow the `area:` labels: `core`,
  `catalog`, `workspace`, `judge`, `progress`, `content`, `ui`, `cli-mcp`, `desktop`, `docker`, `ci`.
- The PR body says `Closes #<issue>`. One issue, one concern, one PR.
- **No attribution.** No `Co-Authored-By` naming an AI, no "Generated with" line, in commits, PRs,
  issues or comments.
- **Land through the merge queue:** once checks are green, `gh pr merge <n> --auto --squash`. Never
  `--admin`. If the queue drops it, read why on the PR timeline, fix, push, re-add. If it conflicts
  with `develop`, merge `develop` in first.

## Before you push

- Run `scripts/checks.sh` (from #1 on): format, lint, typecheck, unit and property tests, parity.
- Add tests for what you changed. Property tests (proptest in Rust, fast-check in TypeScript) where
  there is an invariant; a state-machine test where there is a lifecycle; a bug fix brings the test
  that fails without it.
- Update `docs/architecture/<area>.md` and `docs/parity.json` when you change what they describe.
- Never commit a secret. The repository is public.

## When you find something else

If you hit a problem that deserves its own issue (a bug outside your scope, a missing piece another
issue should have covered, a design question), **file it, do not fix it in passing**:

```
gh issue create --repo anydagorg/morecode --title "<what>" --milestone "Wave 3 · Update" \
  --label "type: bug|type: feature" --label "area: <area>" --label "size: S|M|L" \
  --label "agent: light|standard|deep" --label "status: ready|status: triage" --body-file <file>
```

Give it Why, Scope, Out of scope and Acceptance criteria. If it blocks your issue, record the
relationship (`gh api -X POST repos/anydagorg/morecode/issues/<yours>/dependencies/blocked_by -F issue_id=<its database id>`)
and stop. Add it to the project: `gh project item-add 2 --owner anydagorg --url <issue url>`. **Name every issue you filed in your final report**;
the orchestrator adds it to the tracker and the queue.

## Your final report

End with one block: the issue, the PR URL, its head SHA, the state of checks and the merge queue,
the issues you filed, and anything the next issue in the DAG needs to know.
