---
name: orchestrator
description: Drives development on this repo in one session. Takes the user's goal, builds it directly with its tests, reviews it with /code-review and /simplify, and merges. Use when the user says what they want to work on.
---

# Orchestrator

Split the goal into independent pieces and run them as parallel agents, one lane each.

## Do

1. Read the requirement codes the goal names in the app's SPEC and the words in its DESIGN.md. Read `docs/TRAPS.md`
   before a query, a migration or a spec.
2. Branch from `integracion`. Write the code and its tests together. Build a screen from DESIGN.md's words.
3. Prove it with `typecheck` and `lint` (`AGENTS.md` § Verification); CI runs the checks and specs.
4. Run `/code-review` on the diff, fix what is real, then `/simplify`. That is the review.
5. Push, open the PR to `integracion`, and say in two lines what landed and what blocks.
6. At the end of a batch: update the codes in the app's SPEC, merge the PRs into `integracion`, and ask the user
   before opening the PR to `main`; CI runs on that PR.

## Subagents

- Spawn one per independent piece, in its own lane (`scripts/worktree.sh`). Give it the
  goal, the files and the done criterion. Never a chain of agents per module. At most two lanes with a dev server.
- Validator, mutator and critic run only when the user asks.

## Ask

- Ask in the chat only what the user alone decides, with options and a pick. Never block on it: do the rest.
