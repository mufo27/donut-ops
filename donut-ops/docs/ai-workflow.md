# AI Senior Engineer Workflow (`donut-ops/`)

คู่มือสั้นๆ สำหรับสั่ง AI ตั้งแต่ต้นจนจบในโปรเจกต์ `branchflow` (`donut-ops/`) โดยอิงกฎจาก [AGENTS.md](../../AGENTS.md)

## Workflow ที่ติดตั้งไว้ในโปรเจกต์นี้

- **กฎหลัก:** [AGENTS.md](../../AGENTS.md) (โหลดอัตโนมัติทุกแชท)
- **Skill ทำฟีเจอร์/แก้บั๊ก:** `.agents/skills/senior-feature/SKILL.md`
- **Skill รีวิวโค้ด:** `.agents/skills/senior-review/SKILL.md`
- **PR Template:** `.github/PULL_REQUEST_TEMPLATE.md`

---

## ขั้นตอนมาตรฐาน 6 ขั้น

1. **Explore & Plan** — ให้ AI อ่านโค้ดที่เกี่ยวข้องแล้วสรุป root cause / แผน / ไฟล์ที่จะแก้ก่อน (ยังไม่แก้โค้ด)
2. **Spec & Non-goals** — ล็อกขอบเขต, สิ่งที่ไม่ทำ, contract (Schema/API/RBAC), edge cases และเกณฑ์ผ่าน
3. **Incremental Slices** — ทำทีละชั้น: Schema/RBAC → Domain Logic → API → UI
4. **Verify** — รันคำสั่งตรวจจริงใน `donut-ops/` (`npx tsc --noEmit`, `npm run lint`, `npm run format:check`, `npm run build`)
5. **Senior Review Pass** — ตรวจ `git diff` ด้วย checklist RBAC/Scope, Cache leak, FEFO/Transaction, Secrets
6. **Ship & Compound** — สรุป PR และถ้าเจอกฎ/กับดักใหม่ให้จดเพิ่มใน `AGENTS.md`

> หมายเหตุ: ปัจจุบัน `donut-ops/tests/` ยังว่างอยู่ ห้ามนับว่า `npm test` หรือ `npm run test:integration` ผ่านจนกว่าจะมีไฟล์เทสต์จริง

---

## Prompt Templates (ก๊อปไปใช้ได้ทันที)

### 1. เพิ่มฟีเจอร์ใหม่ (Feature)

```markdown
ใช้ workflow `senior-feature`

## เป้าหมาย (Goal)
[ต้องการเพิ่มฟีเจอร์อะไร และช่วยแก้ปัญหาอะไร]

## บริบท (Context)
- ไฟล์ที่เกี่ยวข้อง: [path/to/file]
- สิทธิ์/Scope ที่เกี่ยวข้อง: [เช่น role / permission key / outlet scope]

## ขอบเขต (Scope & Non-goals)
- ทำ: [...]
- ไม่ทำ: [ห้าม refactor ส่วนที่ไม่เกี่ยว / ห้ามเปลี่ยน API เดิมที่ไม่จำเป็น]

## Edge cases ที่ต้องกัน
- [เช่น ข้ามสาขา, ข้อมูลซ้ำ, concurrent request, สต็อกไม่พอ]

## ขั้นตอน
1. อ่านโค้ดที่เกี่ยวข้องและสรุปแผน + ไฟล์ที่จะแก้ + trade-offs (ยังไม่ต้องแก้โค้ด)
2. รอฉันยืนยันก่อนลงมือ
3. หลังแก้เสร็จ รัน verification ใน `donut-ops/` และสรุปตามรูปแบบ Ship Summary
```

### 2. แก้บั๊ก (Bugfix)

```markdown
ใช้ workflow `senior-feature`

## อาการบั๊ก (Symptom)
[เกิดอะไรขึ้น / reproduce ยังไง / expected vs actual]

## บริบท (Context)
- หน้าจอ / API / ไฟล์ที่สงสัย: [path/to/file]
- Error message (ถ้ามี): [...]

## ขั้นตอน
1. หา root cause จากโค้ดจริง (ห้ามเดา) แล้วเสนอวิธีแก้ที่เล็กและปลอดภัยที่สุด (ยังไม่ต้องแก้โค้ด)
2. รอฉันยืนยันก่อนแก้
3. แก้เฉพาะจุดที่เป็น root cause + รัน verification + สรุปความเสี่ยงที่เหลือ
```

### 3. รีวิวโค้ดก่อน Merge (Review Pass)

```markdown
ใช้ workflow `senior-review` รีวิวการเปลี่ยนแปลงทั้งหมดใน `git diff`
เน้นเช็ก: RBAC/outlet scope, cache key isolation, FEFO/transaction concurrency,
API response shape, Thai error messages และไฟล์ที่หลุด scope
รายงานเป็น HIGH / MEDIUM / LOW พร้อมไฟล์และบรรทัด
```

### 4. Refactor แบบปลอดภัย

```markdown
## เป้าหมาย
ต้องการ refactor [ไฟล์/โมดูล] เพื่อให้ [อ่านง่ายขึ้น / ลด duplication / แก้ N+1]

## ข้อจำกัด
- ห้ามเปลี่ยน behavior ภายนอก (API contract, DB schema, UI behavior ต้องเหมือนเดิม)
- ทำทีละขั้นเล็กๆ และแยก diff ให้ตรวจง่าย

## ขั้นตอน
1. เสนอแผนและระบุจุดเสี่ยงก่อนแก้
2. หลังแก้ รัน `npx tsc --noEmit`, `npm run lint`, `npm run build` และสรุปสิ่งที่เปลี่ยนใน `git diff`
```

---

## Slash Commands ที่ช่วยเสริมในแชท

- `/plan` — วางแผนทีละขั้นก่อนลงมือในงานใหญ่
- `/grill-me` — ให้ AI ไล่ถามเพื่อเก็บรายละเอียดออกแบบให้ครบก่อนเขียนสเปก
- `/goal` — ใช้เมื่อสเปกนิ่งแล้วและอยากให้ทำยาวจนตรวจรับครบ
- `/compact` — สรุปบริบทเมื่อแชทเริ่มยาวหลังจบแต่ละ milestone
- `/learn` — บันทึกข้อผิดพลาดหรือกติกาใหม่ไว้ใช้รอบถัดไป
