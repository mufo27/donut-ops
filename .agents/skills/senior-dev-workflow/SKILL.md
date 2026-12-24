---
name: senior-dev-workflow
description: >-
  Guides the AI through a 6-step Senior Engineer development workflow with a live
  progress checklist (Understand & Scope, System Design, Plan & Decompose,
  Build & Quality, Review & Ship, Observe & Follow-up). Use this skill when
  the user asks to implement a new feature, refactor, fix a complex bug, or
  explicitly requests following the senior engineer workflow or checklist.
---

# Senior Engineer Development Workflow

Follow these 6 steps in order when implementing features, refactors, or complex
bug fixes. **Maintain a visible progress checklist** throughout the task so the
user always knows what stage is completed, in progress, or pending.

## Checklist Tracking Rules

1. At the start of the task, initialize the checklist using the template below
   (either in your response or as a task artifact if the task is large) and
   mirror it with `update_steps` when available.
2. Mark statuses accurately as you progress:
   - `[ ]` Pending
   - `[/]` In Progress
   - `[x]` Done
   - `[-]` Skipped (include a short reason)
3. Update the checklist whenever you complete a step or transition to the next
   phase. Do **not** batch-check multiple steps retroactively without actually
   performing and verifying them.
4. For risky or ambiguous changes (schema/migration, RBAC/auth, breaking API,
   destructive actions), pause after **Step 2 (System Design)** and confirm with
   the user before writing code.

## The 6 Steps

### 1. Understand & Scope
- Restate the real business/user problem in 1-2 sentences.
- Separate **in-scope (must have)** from **out-of-scope (later)**.
- Read the relevant existing code, docs, and project rules (e.g., `AGENTS.md`)
  before proposing changes.
- Ask clarifying questions if requirements or trade-offs are ambiguous.

### 2. System Design
- Design the minimal architecture that fits existing conventions: data model /
  API contract, RBAC / security / outlet scope, and key edge cases (e.g., race
  conditions, validation, failure modes, idempotency).
- Identify impact on existing modules and data.
- Keep the design brief (bullet points or a short diagram).

### 3. Plan & Decompose
- Break the work into small, independent, reviewable chunks.
- List the exact files to create/modify, dependencies, and risk points.
- Define clear verification criteria (which tests/checks prove it works).

### 4. Build & Quality
- Implement the smallest clean change that solves the problem, following the
  repository's existing patterns, types, and formatting.
- Add or update relevant tests (unit / integration / E2E as appropriate).
- Run typecheck, lint, and tests — fix failures at the root cause rather than
  bypassing checks.

### 5. Review & Ship
- Self-review your diff for:
  - Logic bugs and unhandled edge cases
  - Security, RBAC, scope, and secret hygiene
  - Unnecessary changes, dead code, or unintended tech debt
- Confirm migration/rollout/sync steps (e.g., DB sync, RBAC sync, env vars)
  and rollback considerations if applicable.

### 6. Observe & Follow-up
- Summarize what changed (with clickable file links), how it was verified, and
  any checks that could not be run.
- Note follow-up items, monitoring signals, or documentation updates needed.

---

## Checklist Template

Copy and update this block for every task:

```markdown
### Senior Dev Checklist — <Task Name>
- [ ] **1. Understand & Scope** — สรุปโจทย์, ขอบเขต in/out, อ่านโค้ดที่เกี่ยวข้อง
- [ ] **2. System Design** — ออกแบบ data/API/security/edge cases และผลกระทบ
- [ ] **3. Plan & Decompose** — แตกงานย่อย, ระบุไฟล์/ความเสี่ยง/เกณฑ์ทดสอบ
- [ ] **4. Build & Quality** — เขียนโค้ดตาม convention, เพิ่ม test, รัน typecheck/lint/test
- [ ] **5. Review & Ship** — ตรวจ diff (logic/security/scope), สรุป migration/rollout/rollback
- [ ] **6. Observe & Follow-up** — สรุปผลส่งมอบ, สิ่งที่ต้องเฝ้าระวัง, งานต่อยอด
```
