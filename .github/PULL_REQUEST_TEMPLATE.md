## Problem / Goal

<!-- อธิบายปัญหาที่แก้หรือฟีเจอร์ที่เพิ่มสั้นๆ -->

## Solution

<!-- สรุปแนวทางที่ทำและไฟล์สำคัญที่เปลี่ยน -->

## Verification

- [ ] `npx tsc --noEmit` (inside `donut-ops/`)
- [ ] `npm run lint`
- [ ] `npm run format:check`
- [ ] `npm run build`
- [ ] Tests: <!-- ระบุผลจริง หรือระบุ N/A / reason หากยังไม่มีไฟล์เทสต์ใน donut-ops/tests/ -->

## Senior Review Checklist

- [ ] RBAC & outlet scoping (`@/lib/scope`) checked
- [ ] Cache keys include `scope` and `perm` (if cached GET touched)
- [ ] Multi-step stock/document writes wrapped in `prisma.$transaction` & FEFO helpers used (if applicable)
- [ ] No secrets, `.env*`, `*.log`, or unrelated refactors in diff
- [ ] UI copy & API error messages are in Thai

## Risk / Rollback / Follow-ups

<!-- เช่น DB migration, sync-rbac.ts, env vars หรือความเสี่ยงที่ต้องจับตา -->
