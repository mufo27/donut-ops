# BranchFlow v3 — ระบบศูนย์กระจายสินค้าและเครือข่ายสาขา (DC Model)

## อัปเกรดเป็น BranchFlow

ชื่อที่แสดงบนหน้าจอและไฟล์ส่งออกเปลี่ยนเป็น BranchFlow ชื่อฐานข้อมูล โวลุ่ม Docker บัญชีสาธิตและค่าที่บันทึกในเบราว์เซอร์ยังใช้ชื่อเดิมเพื่อให้ใช้งานต่อได้

- ฐาน v3 เดิม ให้หยุดการเขียนข้อมูล สำรองฐานด้วย `pg_dump -Fc` และทดสอบกู้คืนด้วย `pg_restore` บนฐานแยกก่อนอัปเกรด ตรวจสอบว่า `DATABASE_URL` ชี้ถูกฐาน แล้วรัน `npx prisma db execute --schema prisma/schema.prisma --file prisma/upgrade-branchflow.sql` ครั้งเดียวก่อนเริ่มแอปรุ่นใหม่ ตามด้วย `npm run build` สคริปต์นี้ใช้กับ schema v3 เดิมเท่านั้น ถ้าซิงก์ schema ใหม่แล้วให้ข้ามขั้นตอนนี้ ห้าม seed บนฐานที่ต้องเก็บข้อมูล
- ฐานพัฒนาใหม่ ใช้ `npm run db:push` ตามปกติ
- ทุกบิลขายปลีกต้องมีกะที่เปิดอยู่สำหรับพนักงานและสาขา ใช้หน้า POS หรือ `POST /api/v1/shifts` พร้อม `{"action":"open","outletId":"out_ud1","amount":500}` ก่อนขาย สำหรับ POST /api/v1/sales แบบ RETAIL ต้องส่ง `shiftId` ของกะที่เปิด, `expectedTotal` จากยอดที่ยืนยันใน /promotions/preview และ `requestId` แบบ UUID เดิมเมื่อส่งบิลซ้ำ ลูกค้า API เดิมต้องอัปเดตพร้อมกัน หากได้ 409 PRICE_CHANGED ต้องโหลดราคาใหม่และยืนยันอีกครั้ง การปิดกะล็อกบิลในกะนั้นจากการ VOID ตรวจสอบก่อนปิด ผู้จัดการร้านหรือผู้ดูแลคนอื่นอนุมัติได้จากประวัติกะ
- ยอดพร้อมขายตัดล็อตหมดอายุออก สินค้าใกล้หมดอายุหมายถึงยังขายได้และเหลือไม่เกิน 5 วัน คาดการณ์เติมของเลือกยอดเฉลี่ย 7/14/30 วัน บวกยอดขั้นต่ำเป็นสต๊อกสำรอง ไม่เกินเพดานที่ตั้งไว้
- กำไรใช้ต้นทุนล็อตที่บันทึกในบิล บิลเก่าที่ไม่มีข้อมูลใช้ต้นทุนอ้างอิงปัจจุบัน ค่าสิทธิ์เป็นประมาณการตามอัตราปัจจุบัน วงเงินเครดิตใช้บันทึกข้อมูล ยังไม่บังคับใช้กับรายการขาย

## ทดสอบ

`npm test` รันชุดทดสอบหน่วย หลัง build ใช้ `npm run test:integration` กับ PostgreSQL ชั่วคราวที่ผ่านการ seed เท่านั้น กำหนด `DATABASE_URL` ใน environment ให้ใช้ host `127.0.0.1` และชื่อฐาน `branchflow_test` ชุดทดสอบเริ่มเซิร์ฟเวอร์ที่พอร์ต 33147 และเขียนรายการขาย สต๊อก และกะจริงในฐานทดสอบ ดูลำดับการรันใน `../.github/workflows/branchflow.yml`

> โมเดลธุรกิจ: เครือข่าย Daily Donuts ปรับเป็น **ศูนย์กระจายสินค้า (Distribution Center) แบบ 7-11** — DC ซื้อสินค้าสำเร็จรูปจากซัพพลายเออร์หลายราย รับเข้าเป็น **ล็อต (เลขล็อต + วันหมดอายุ)** กระจายให้สาขาตาม **รอบส่ง** โดยหยิบสินค้าแบบ **FEFO (หมดอายุก่อนออกก่อน)** สาขาขายปลีก/ส่ง · ไม่มีสายการผลิตในระบบ
> เอกสาร SDLC ชุด v3: `../donut-ops-spec-v3/` (01–06)

### สิทธิ์และการทดสอบ Phase 1

- ต้นทุนอ้างอิงในข้อมูลหลักแก้ได้โดย Admin เท่านั้น การรับเข้าบันทึกต้นทุนจริงในล็อตโดยไม่เปลี่ยนราคากลาง
- PO ที่ไม่มีเขตให้ Admin อนุมัติ กรณีนี้ควรให้เจ้าหน้าที่ DC สร้าง เพราะห้ามอนุมัติงานตนเอง เมื่อมีเขตต้องใช้ผู้จัดการเขตที่ตรงกับ DC
- การยกเลิกบิลและปรับสต๊อกหรือบันทึกของเสียต้องส่ง reason ส่วนรายจ่ายต้องส่ง note พนักงานเห็นและยกเลิกบิลตนเองในกะเปิด ผู้จัดการดูประวัติทั้งร้านและยกเลิกได้เฉพาะกะเปิด ส่วนลดขายปลีกคำนวณจากโปรโมชั่นฝั่ง Server
- ไม่มีการแก้ schema ข้อมูลสิทธิ์ขณะทำงานอ่านจาก src/lib/rbac.ts โดยตรง ไม่ต้อง seed ฐานเดิม ให้ผู้ใช้เปิดหน้าใหม่หลังอัปเกรด หากต้องย้อนกลับให้คืนเวอร์ชันแอปและ client พร้อมกัน ระวังเวอร์ชันเก่าไม่มีข้อจำกัดสิทธิ์ชุดนี้
- ใช้ Chrome ที่ติดตั้งในเครื่อง ตั้ง BRANCHFLOW_BROWSER=1 ก่อน npm run test:integration เพื่อเพิ่มการทดสอบหน้าเว็บบน localhost ต้องใช้ฐานทดสอบที่ seed ใหม่เท่านั้น

### ตรวจงาน P3–P4

- เมนูโปรดอยู่ใน Ctrl+K การเลือกคอลัมน์และตัวกรองตารางผูกกับบัญชีในแท็บนั้น ไฟล์ CSV ส่งออกรายชื่อตามคำค้น ส่วน Excel มีชีตกระทบยอดตามสาขาและช่วงวันที่
- ช่วงวันที่ของแดชบอร์ดเริ่มที่เที่ยงคืนไทย งานค้างแสดงสถานะปัจจุบันทุกช่วง ยอดขายรวมขายส่งอยู่แล้ว ใช้เวลาขายสำหรับบิลยกเลิก และเวลาปิดกะสำหรับผลต่างเงินสด
- POS พักได้หนึ่งบิลต่อสาขาในหน้าปัจจุบัน ไม่จองสินค้าและไม่คงไว้เมื่อโหลดหน้าใหม่ ตรวจราคาและสต๊อกซ้ำก่อนขาย เงินรับใช้คำนวณเงินทอนที่เครื่อง ประวัติบิลเปิดใบเสร็จและพิมพ์ด้วยเบราว์เซอร์
- รับ PO บางส่วนได้โดยใส่ยอดจริงครบทุกบรรทัดและปิดใบตามกฎเดิม ตรวจนับตามล็อตด้วยจำนวนจริงพร้อมเหตุผล ไม่มีขั้นอนุมัติเพิ่มตาม D5 อายุคงเหลือใช้เวลา ณ ขณะทำรายการ ภายใน 120 ชั่วโมงและยังไม่หมดอายุถือว่าใกล้หมดอายุ

## Live demo

[เปิด BranchFlow Portfolio](https://branchflow-portfolio.vercel.app) · เลือกบัญชีตัวอย่างที่หน้าล็อกอิน ข้อมูลสาธิตใช้ร่วมกัน กรุณาอย่ากรอกข้อมูลจริง เว็บสาธารณะปิดการเพิ่ม แก้ไข และลบบัญชีผู้ใช้

## Tech Stack

Next.js 14 (App Router) · TypeScript · Tailwind CSS + shadcn/ui (Clean Minimal mono, Light/Dark) · lucide-react · Prisma · PostgreSQL 16 · NextAuth (RBAC 7 บทบาท + outlet scope บังคับ backend) · TanStack Query · Recharts · Zod · exceljs · swagger-ui-dist · Docker Compose

## วิธีรัน — คำสั่งเดียว

```bash
docker compose up -d --build
```

| บริการ      | URL                            | หมายเหตุ                                                                                        |
| ---------- | ------------------------------ | ---------------------------------------------------------------------------------------------- |
| แอป        | http://localhost:3000          | ครั้งแรก ~1–2 นาที: build → sync schema → seed อัตโนมัติ                                             |
| pgAdmin4   | http://localhost:5050          | desktop mode (ไม่ต้อง login) · server "BranchFlow Postgres" ลงทะเบียน sẵn — connect ใช้รหัส `donut` |
| Swagger UI | http://localhost:3000/api-docs | ต้อง login ก่อน · สเปก JSON ที่ `/api/v1/openapi`                                                  |
| Postgres   | host port **5433**             | user/pass `donut`/`donut` db `donutops` (ไม่ชนโปรเจกต์อื่น)                                        |

> หากมีฐานเดิม ให้สำรองและทดสอบบนสำเนาแยกก่อนอัปเกรด เก็บ volume เดิมไว้

## วิธีรันแบบ Dev (hot reload)

ใช้ .env.example เป็นแม่แบบ กำหนด BRANCHFLOW_ENV=development และใช้ฐานใหม่สำหรับพัฒนาเท่านั้น ฐานเปล่าไม่มีบัญชี หากต้องการบัญชีตัวอย่างให้ใช้ Docker Compose แยก ดู [คู่มือก่อนเปิดระบบ](docs/operations.md) ก่อนตั้งค่าและทดสอบ

```bash
docker run -d --name donutops-pg -e POSTGRES_USER=donut -e POSTGRES_PASSWORD=donut -e POSTGRES_DB=donutops -p 5433:5432 postgres:16-alpine
npm install
npx prisma db push
npm run dev
```

## โมดูลหลัก (v3)

- **รับเข้าสินค้า (DC)** — `/receiving`: สร้าง PO สินค้าสำเร็จ (ราคาซื้อเติมอัตโนมัติจากตารางราคาซัพพลายเออร์) → อนุมัติ → **รับเข้าเป็น lot** (บังคับเลขล็อต + วันหมดอายุอนาคต, รับซ้ำ = 409)
- **สต๊อก lot-level** — `/stock` 3 แท็บ: ยอดรวม / ราย lot (อายุคงเหลือเป็น pill สี) / ประวัติ movement อ้าง lot · invariant `Stock.qty = ผลรวม lot` ตรวจได้ใน System Console
- **FEFO ทุกการจ่ายออก** — ส่ง/ขาย/waste ระบบเลือก lot หมดอายุก่อนเสมอ · **บล็อก lot หมดอายุ** (LOT_EXPIRED) · กัน race ด้วย conditional update ใน transaction
- **ส่งสินค้า (DO)** — DC → สาขา: ส่งแล้วสาขาได้ **lot เดิม อายุเดิม** · ตรวจรับกรอกจำนวนจริง ส่วนต่างเป็น waste ของ DC คิดต้นทุนตาม lot ที่หายจริง
- **รอบส่ง (Delivery Trip)** — `/trips`: 1 เที่ยว = หลาย DO ตามสายทาง · ออกรอบ = ส่งทุกใบใน transaction เดียว (ใบใดของไม่พอ ทั้งรอบไม่ออก) · จบรอบเมื่อทุกใบตรวจรับแล้ว
- **สั่งสินค้า (StockRequest)** — ร้านสร้างเอง (MANUAL) หรือ **ระบบร่างให้ (AUTO)** จากกฎเติมสต๊อก → DC อนุมัติเป็น DO / ปฏิเสธ
- **เติมสต๊อกอัตโนมัติ** — `/replenishment`: กฎ min/max ต่อสาขา×สินค้า · คำแนะนำ = max − คงเหลือ − ของกำลังมา (SR ค้าง + DO ยังไม่รับ) · เลือกรายการแล้วร่าง SR(AUTO) ได้ในคลิกเดียว ไม่สร้างซ้ำของค้าง
- **ขาย / POS** — ราคาปลีก + โปร "ซื้อ 10 แถม 1" + **scan barcode** · ตัดสต๊อก FEFO · VOID คืนสต๊อกเข้า lot เดิม
- **ขายส่ง (Wholesale)** — ลูกค้า/ตัวแทน + ราคาส่ง
- **ของเสีย (Waste)** — ระบุ lot หรือให้ระบบเลือก FEFO · คิดมูลค่าจากต้นทุน lot จริง
- **พยากรณ์** — ฝังแดชบอร์ด DC: "แนะนำสั่งซื้อ" = ยอดขายเฉลี่ย × (lead time + 7 วัน) + เผื่อ 12% − คงเหลือ − PO ค้าง · แดชบอร์ดร้าน: สินค้าต่ำกว่า min
- **รายงาน** — summary / network (เพิ่ม lot ใกล้หมดอายุรายสาขา) / executive cockpit / **expiring (มูลค่าของใกล้หมดอายุแยก DC/สาขา)** / export Excel (ชีทสรุป + เครือข่าย + **ล็อตใกล้หมดอายุ**, scope บังคับ)
- **แดชบอร์ดแยกบทบาท** — HQ_ADMIN = System Console (สุขภาพระบบ + integrity Stock=Σ lot + งานค้าง + audit), EXECUTIVE = cockpit read-only, ที่เหลือ = สรุปงานของตัวเอง
- **แจ้งเตือนตามบทบาท** — low stock / expiring / SR-DO-PO ค้าง / ระบบร่างใบขอ + LINE mock
- **ข้อมูลหลัก** — สาขา/แฟรนไชส์ซี/หน่วย/หมวด/ซัพพลายเออร์ + **ราคาซื้อต่อสินค้า** / สินค้า (sku, barcode, ทุน, ปลีก, ส่ง, แพ็ค, อายุเก็บ) / โปรโมชั่น + Import Excel (สินค้า)
- **จัดการผู้ใช้** — roster จัดกลุ่มตามสถานที่ (ส่วนกลาง → DC → จังหวัด → ร้าน), soft delete + กู้คืน, สถานะทำงาน/ลาออก/เลิกจ้าง, กฎ HQ_ADMIN 1 คน + ผู้จัดการ 1 คน/ร้าน
- **API Docs (Swagger)** — `/api-docs` (เมนูเฉพาะ HQ_ADMIN) ครอบคลุมทุก endpoint + schema + error codes
- ทุกตารางมี pagination · ทุกเอกสารระบุผู้สร้าง/อนุมัติ/ส่ง/รับ · ทุก mutation มี audit

## บทบาท (RBAC 7)

| บทบาท             | ขอบเขต                                                             |
| ----------------- | ------------------------------------------------------------------ |
| HQ_ADMIN (คนเดียว) | ทั้งเครือข่าย + ตั้งค่าระบบ                                               |
| EXECUTIVE         | cockpit ทั้งเครือข่าย (อ่านอย่างเดียว)                                    |
| NETWORK_MANAGER   | สาขาในจังหวัดที่ดูแล · อนุมัติ PO                                          |
| DC_STAFF          | ศูนย์กระจายสินค้า: ซื้อ/รับเข้า lot/อนุมัติใบขอ/หยิบ FEFO/รอบส่ง                |
| STORE_MANAGER     | ร้านที่ตนประจำ (1 คน/ร้าน): ขอสินค้า/ตั้งกฎ min/max/ตรวจรับ/ขายปลีก+ส่ง/waste |
| CASHIER           | POS + ตรวจรับ ล็อก 1 สาขา                                            |
| ACCOUNTANT        | รายงาน + รายจ่ายทั้งเครือข่าย                                           |

scope บังคับที่ backend ทุก endpoint — ขอข้ามสาขาได้ 403 OUT_OF_SCOPE

## บัญชีทดลอง (รหัสผ่าน `123456`)

| บทบาท            | อีเมล                                                                       |
| ---------------- | -------------------------------------------------------------------------- |
| ผู้ดูแลระบบ         | admin@donutops.test (ณัฐพล ศรีอุดม)                                           |
| ผู้บริหาร           | exec@donutops.test (อานนท์ กิตติวรกุล)                                         |
| ฝ่ายบัญชี           | account@donutops.test (สุนิสา แสงจันทร์)                                       |
| เจ้าหน้าที่ DC       | produce@donutops.test (สมโภชน์ ขันติโย) / produce2@donutops.test (สายันต์ โสภา) |
| ผู้จัดการเขต        | manager@donutops.test (อุดรธานี) / manager2@donutops.test (ขอนแก่น)           |
| ผู้จัดการร้าน        | sm-ud-01@ / sm-ud-02@ / sm-kk-01@ / sm-kk-02@donutops.test                 |
| พนักงาน           | cashier@ / cashier-ud-02@ / cashier-kk-01@ / cashier-kk-02@donutops.test   |
| ลาออก (ตัวอย่าง)   | account2@donutops.test — ล็อกอินไม่ได้ ประวัติยังอ้างอิงได้                          |
| พักใช้งาน (ตัวอย่าง) | cashier-old@donutops.test — soft delete กู้คืนได้                              |

รวม 17 บัญชี · seed: DC 1 + สาขา 4 (2 จังหวัด) + ซัพพลายเออร์ 5 + สินค้า 63 SKU 5 หมวด + ยอดขาย 60 วัน (2,599 บิล) + lot หลายอายุ + รอบส่ง + กฎ min/max + ใบขอ AUTO ค้าง

## Deploy ขึ้น Vercel + Neon

เว็บสาธิตใช้โปรเจกต์ `branchflow-portfolio` บน Vercel และ Neon ในสิงคโปร์ ฐาน Neon เป็นสำเนาจาก Docker ครั้งเดียว การเปลี่ยนข้อมูลในเครื่องจะไม่ซิงก์ขึ้นเว็บ ห้ามรัน seed ทับฐานสาธิตเพราะคำสั่งนี้ล้างข้อมูลเดิม

การเผยแพร่ครั้งถัดไปให้ตรวจโปรเจกต์ที่เชื่อมด้วย `vercel project inspect branchflow-portfolio` แล้วใช้ `vercel deploy --prod` จากโฟลเดอร์ `donut-ops/` เมื่อได้รับคำสั่ง โปรเจกต์นี้ไม่ได้ตั้งให้ deploy อัตโนมัติเมื่อ push

| ชื่อ                | ค่า                                                    |
| ----------------- | ----------------------------------------------------- |
| `DATABASE_URL`    | Neon pooled URL สำหรับแอป เก็บเป็น Secret บน Vercel      |
| `NEXTAUTH_SECRET` | random 32+ ตัว                                         |
| `NEXTAUTH_URL`    | ใช้ URL อัตโนมัติของ Vercel หรือกำหนดโดเมนเองเมื่อเปลี่ยนโดเมน |

ตั้งค่า `BRANCHFLOW_PORTFOLIO=1` ใน `vercel.json` เพื่อรักษาบัญชีสาธิต ส่วน Docker ยังใช้สิทธิ์ตามบทบาทเดิม

## สถานะการทดสอบ (v3)

- ผ่าน `npm run build` (type-check + 68 routes/pages)
- ผ่าน E2E smoke บน Docker **14/14**: login 7 บทบาท · PO→อนุมัติ→รับเข้า lot · receive ซ้ำ 409/expiry อดีต 422 · SR→convert (ซ้ำ 409) · dispatch FEFO หยิบ lot เก่าสุดก่อน · เกินสต๊อก INSUFFICIENT_STOCK / เหลือแต่ lot หมดอายุ LOT_EXPIRED · ตรวจรับบางส่วน→variance+waste DC · trip depart ทั้งรอบ/ของไม่พอทั้งรอบไม่ออก · replenishment suggest+generate AUTO (ซ้ำ 422) · POS โปร 10 แถม 1 + barcode · VOID คืน lot เดิม · scope ข้ามสาขา 403 · export xlsx · integrity Stock=Σ lot
- QA ภาษาไทย: สแกน CJK/เวียดนาม/อิโมจิ ทั้ง src + prisma + เอกสาร v3 = 0 ประเด็น
- ตรวจ UI ผ่านเบราว์เซอร์จริง: login → System Console (v3, integrity 0) → สต๊อก/รายล็อต (FEFO sort + badge หมดอายุ + pagination) → เติมสต๊อก → รอบส่ง → รับเข้า PO · สลับ Dark mode Render ถูกต้อง · ไม่มี console error
- pgAdmin4 (5050) + Swagger (/api-docs) ใช้งานได้เลย

## โครงสร้าง

```
prisma/        schema v3 (StockLot/Trip/ReplenishmentRule/SupplierProduct) + seed + wait-db/seed-check
docker/        pgadmin-servers.json (pre-register Postgres)
src/lib/       prisma, auth, rbac, api, crud, stock (lot), fefo, dispatch, trip, replenish, forecast, pricing, promo, notify, audit, scope, openapi, utils, client
src/components/      AppShell, CrudTable, SupplierPrices, ImportPanel, AdminConsole, Pager, mode-toggle, providers
src/app/(auth)/login · (dashboard)/{executive,pos,receiving,trips,replenishment,dispatch,stock-requests,wholesale,stock,waste,expenses,master,promotions,audit,settings,notifications}
src/app/api-docs     Swagger UI · src/app/api/v1/openapi  สเปก OpenAPI 3.0
src/app/api/v1/      REST handlers (ตรวจ RBAC + outlet scope ทุกตัว)
```

## เอกสาร SDLC

`../donut-ops-spec-v3/` (01 BRD/SRS · 02 ERD/Permission · 03 Architecture · 04 API Contract · 05 Wireframe · 06 Roadmap/Test matrix) — ผ่าน gate แล้วจึงโค้ด · ชุด v2 เก็บไว้ที่ `../donut-ops-spec-v2/`
