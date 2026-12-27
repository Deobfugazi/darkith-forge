# Darkith Agent Portal

Use this page as the portable start point for any AI or human agent working on
Darkith. It assumes no particular vendor, model, IDE, shell, or GitHub integration.
Tools and permissions vary by agent; the repository's checked-in instructions
remain authoritative.

**Publication:** This portal and its README entry point are currently in the local
worktree only. They are not yet visible from GitHub or Pages.

## One-tap destinations

| Need | Open |
|---|---|
| Work board | [Deobfugazi Project 1 — Homekeeper](https://github.com/users/Deobfugazi/projects/1) |
| Your GitHub notifications | [Notifications inbox](https://github.com/notifications) |
| Project status field | [Status field settings](https://github.com/users/Deobfugazi/projects/1/settings/fields/Status) |
| Project automations | [Project workflows](https://github.com/users/Deobfugazi/projects/1/workflows) |
| Source repository | [darkith-forge](https://github.com/Deobfugazi/darkith-forge) |
| Repository CI and build runs | [GitHub Actions](https://github.com/Deobfugazi/darkith-forge/actions) |
| Public README reader | [Darkith launchpad](https://deobfugazi.github.io/darkith-forge/) |
| Omega execution roadmap | [Omega Blueprint Roadmap](OMEGA-BLUEPRINT-ROADMAP.md) |
| Current durable work queue | [`TASKS.md`](../TASKS.md) |
| Repository operating rules | [`AGENTS.md`](../AGENTS.md) |
| Governing source of truth | [`DARKITH.md`](../DARKITH.md) |

Project 1 already has standard fields including `Assignees` and `Status`; its
Status options are `Todo`, `In Progress`, and `Done`. The proposed `Agent Role`,
`Omega Phase`, and `Priority` fields have **not** been added because this session
could read the project but was not granted project-write access.

## Copy into any agent

Replace the bracketed task line, then paste this block into the agent you are
using. Give it the repository URL or open the repository in that agent's
workspace.

```text
You are working with Deobfugazi on darkith-forge:
https://github.com/Deobfugazi/darkith-forge

Task: [WRITE THE SPECIFIC TASK HERE]

Before acting, inspect the repository's complete AGENTS.md, RESUME.md, TASKS.md,
and DARKITH.md. Follow those repository rules and the current task board. For
Omega work, also read docs/OMEGA-BLUEPRINT-ROADMAP.md. Do not assume the
repository, branch, device, credentials, or tools match another agent's session.

Make the smallest complete change that addresses the task. Check for existing
implementations and generators first; edit canonical sources, not generated
copies. Preserve unrelated work. Never expose, request, or store credentials.
Do not claim GitHub, device, build, or vendor capabilities unless you actually
have the required access and evidence.

Report results distinctly as PASS, FAIL, SKIP, BLOCKED, or NOT RUN. A skipped
check is not a pass. Bind important test and build evidence to the exact source
revision; distinguish source changes, compiled artifacts, independent review,
and physical-device results. Follow the repository's current branch and
publication policy; do not force-push or rewrite history.

At the end, give me: what changed, the exact validation results, remaining
blockers, and whether anything was committed or published.
```

## Quick navigation

- **Project board** is where work cards and status live.
- **Project workflows** automate changes to those cards.
- **Repository Actions** run source checks, builds, and deployment workflows.
- **The roadmap** orders Omega admission work; it does not imply any phase passed.
- **This portal** is a reusable entry point, not an access grant. Each agent must
  use only the tools and permissions actually available to it.

## Current access boundary

Project 1 was readable in the current session, but attempting to create project
fields returned `Resource not accessible by integration`. The separate browser
session was not authenticated. No project fields, views, or automations were
changed. A project administrator can add the proposed fields or grant a
project-write-capable integration before that portion is configured.
