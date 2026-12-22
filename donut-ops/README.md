# DonutOps — ระบบบริหารเครือข่ายสาขาและศูนย์ผลิต (v2)

> โมเดลธุรกิจอ้างอิงจริง: **บริษัท เดย์ลี่ โดนัท ฟู้ด แอนด์ เบฟเวอเรจ จำกัด (Daily Donuts)** — แฟรนไชส์ โดนัท, ศูนย์ผลิตกลางส่งสาขา (hub-and-spoke), ขายปลีก + ขายส่ง, สดใหม่ไม่ค้างคืน

## Live demo

**https://donut-ops-two.vercel.app** — deploy บน Vercel + ฐานข้อมูล Neon (PostgreSQL)

login ได้ทันทีด้วยบัญชีทดลองด้านล่าง (รหัส `123456`) · ทดสอบบน live ผ่าน **18/18** (login, รายงาน, export Excel, RBAC, data scope, การแจ้งเตือนรายบทบาท)

> หมายเหตุ: Neon แผนฟรีจะ **พัก (suspend) เมื่อไม่ใช้ ~5 นาที** — เข้าครั้งแรกอาจรอ 2–5 วินาทีให้ฐานข้อมูลตื่น

## Tech Stack (full-stack Next.js)

Next.js 14 (App Router) · TypeScript · **Tailwind CSS + shadcn/ui** (Clean Minimal, Light/Dark) · **lucide-react** icons · Prisma · PostgreSQL 16 · NextAuth (RBAC + outlet scope) · TanStack Query · Recharts · Zod · exceljs · Docker Compose

## วิธีรัน (แนะนำ) — คำสั่งเดียว

```bash
docker compose up -d --build
```

เปิด http://localhost:3000 (ครั้งแรก ~1–2 นาที: build → sync schema → seed อัตโนมัติ)

- app = พอร์ต **3000** · postgres = host **5433** (ไม่ชนโปรเจกต์อื่น)

## วิธีรันแบบ Dev (hot reload)

```bash
docker run -d --name donutops-pg -e POSTGRES_USER=donut -e POSTGRES_PASSWORD=donut -e POSTGRES_DB=donutops -p 5433:5432 postgres:16-alpine
npm install
npx prisma db push && npx tsx prisma/seed.ts
npm run dev
```

## Deploy ขึ้น Vercel + Neon (Postgres บนคลาวด์)

> GitHub Pages ใช้ไม่ได้ (โปรเจกต์มี API routes + ฐานข้อมูล ต้องมี server) — GitHub เป็นแค่แหล่งโค้ด แล้วให้ Vercel pull ไป build

**1) สร้างฐานข้อมูลบน Neon** ([console.neon.tech](https://console.neon.tech))
- New Project → ตั้งชื่อ เช่น `donutops` → region เลือกใกล้ไทย (Singapore)
- เปิด **Connection Details** → คัดลอก **pooled** connection string (hostname มี `-pooler`)

**2) สร้าง schema + ข้อมูลตัวอย่างจากเครื่องเรา** (Neon ไม่รัน seed ตอน boot)

```bash
# Windows PowerShell
$env:DATABASE_URL="postgresql://USER:PASS@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true&connection_limit=1"
npx prisma db push
npx tsx prisma/seed.ts
```

- `sslmode=require` จำเป็น (Neon บังคับ TLS)
- `pgbouncer=true` จำเป็นตอน seed/migrate ผ่าน connection pool
- ถ้า seed error เรื่อง prepared statement → สลับไปใช้ **direct** URL ชั่วคราว แล้วกลับมาใช้ pooled ใน Vercel

**3) Import เข้า Vercel** ([vercel.com/new](https://vercel.com/new))
- เลือก repo `mufo27/donut-ops` → Framework: **Next.js** (ตรวจเจออัตโนมัติ) → Build/Install/Output ใช้ค่า default
- ตั้ง **Environment Variables** (Production + Preview):

| ชื่อ | ค่า |
| --- | --- |
| `DATABASE_URL` | pooled URL จากข้อ 2 (ใส่ `?sslmode=require&pgbouncer=true&connection_limit=1`) |
| `NEXTAUTH_SECRET` | ค่า random 32+ ตัว — `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXTAUTH_URL` | `https://<project>.vercel.app` (ใส่หลัง deploy ครั้งแรกแล้ว re-deploy) |

- กด **Deploy** — `npm run build` ใน repo already = `prisma generate && next build`

**4) หลัง deploy เสร็จ** → เปิด `NEXTAUTH_URL` แล้ว login ด้วยบัญชีทดลอง (ตารางข้างล่าง)

### ปัญหาที่เจอบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
| --- | --- |
| `Can't reach database server` / `P1001` | ใช้ URL ที่ไม่มี `sslmode=require` หรือใช้ hostname ที่ไม่ใช่ pooler จากนอก VPC |
| `Unknown binary target` ตอน build | Prisma 5.x ใช้ได้แค่ `rhel-openssl-3.0.x` / `linux-arm64-openssl-3.0.x` (ชื่อ `rhel-linux-x64` มีใน Prisma 6 เท่านั้น) |
| Function ล่ม/timeout ที่หน้ารายงาน | ใส่ `export const maxDuration = 60` ไว้ใน route หนักแล้ว (reports/*, admin/console) — ถ้ายังช้าให้ลดช่วงวันที่ในหน้า |
| login เด้งกลับหน้า Login ตลอด | `NEXTAUTH_URL` ไม่ตรงโดเมนจริง หรือ `NEXTAUTH_SECRET` เปลี่ยนระหว่าง session (แก้ env แล้ว redeploy) |
| ข้อมูลหายหลังสร้าง project ใหม่ | ต้องรัน seed เองทุกครั้ง (Vercel ไม่รัน entrypoint ของ Dockerfile) |

**หมายเหตุสำหรับ demo:** Neon แผนฟรีจะ **suspend project เมื่อไม่ใช้ ~5 นาที** → request แรกช้าลง และ **Hobby plan ของ Vercel มีข้อจำกัด bandwidth/ชั่วโมง function** ถ้าเดโมแล้วช้า ให้ redeploy หรืออัปเกรด

## บัญชีทดลอง (รหัสผ่าน `123456`)

| บทบาท              | อีเมล                                          | ขอบเขตข้อมูล (data scope)                                                          | สลับสาขา       |
| ------------------ | --------------------------------------------- | -------------------------------------------------------------------------------- | ------------- |
| HQ_ADMIN (คนเดียว)  | admin@ (ณัฐพล ศรีอุดม)                       | ทุกสาขา + ตั้งค่าระบบ                                                                | ✅ ทุกสาขา     |
| EXECUTIVE (ผู้บริหาร) | exec@ (อานนท์ กิตติวรกุล)                    | ภาพรวม/รายงานทั้งเครือข่าย (read-only)                                               | ✅ ทุกสาขา     |
| NETWORK_MANAGER    | manager@ ปิยะพงษ์ (อุดรธานี) / manager2@ จันทร์เพ็ญ (ขอนแก่น) | เฉพาะสาขาในจังหวัดที่ตัวเองดูแล                                                        | ✅ เฉพาะในโซน |
| HUB_PRODUCTION     | produce@ สมโภชน์ / produce2@ วรชัย             | ศูนย์ผลิต (จัดซื้อ/ผลิต/ส่ง)                                                             | ล็อกที่ hub      |
| STORE_MANAGER      | sm-ud-01@ วิไล / sm-ud-02@ ประสิทธิ์ / sm-kk-01@ กานดา / sm-kk-02@ ธีรพงษ์ | ผู้จัดการร้าน — สั่งสินค้าจาก hub, รับของ, ขายปลีก/ส่ง, เช็คสต๊อก เฉพาะร้านที่ตนประจำ (1 คน/ร้าน) | ล็อกร้านเดียว    |
| พนักงาน (CASHIER)   | cashier@ อรุณี / cashier-ud-02@ กมลชนก / cashier-kk-01@ ศิริพร / cashier-kk-02@ บุญมี | POS / ตรวจรับ ของสาขาเดียว (1 บัญชี/ร้าน)                                          | ล็อกสาขาเดียว   |
| ACCOUNTANT         | account@ สุนิสา                                 | รายงาน + ค่าใช้จ่ายทั้งเครือข่าย                                                        | ✅ ทุกสาขา     |
| ลาออก (ตัวอย่าง)    | account2@ ทิพวรรณ                              | สถานะ **ลาออก** + วันที่สิ้นสุด → ล็อกอินไม่ได้ แต่ประวัติเดิมยังอ้างอิงได้                  | —             |
| พักใช้งาน (ตัวอย่าง) | cashier-ud-01-old@ จันทรา                     | **soft delete** → ซ่อนจากตารางผู้ใช้ ไปโผล่แท็บ "พักใช้งาน" กู้คืนได้                | —             |

> รวม 17 บัญชี = ทำงาน 15 · ลาออก 1 · พักใช้งาน 1 · ทุกบัญชีมีข้อมูลบุคลากร: ชื่อ-สกุล, เบอร์โทร, วุฒิการศึกษา, วันที่เริ่มงาน, วันที่สิ้นสุด

> **หลักการ scope:** บังคับที่ backend เสมอ (API กรองตาม `scopeOutlets` — ขอข้ามสาขาได้ 403) ตัวสลับสาขาแสดงเฉพาะสาขาในสิทธิ์ และถ้ามีสาขาเดียวจะล็อกเป็น label ไม่ให้สลับ

## โมดูล (v2 — เครือข่ายสาขาและศูนย์ผลิต hub-and-spoke)

- **แดชบอร์ดแยกตามบทบาท** — HQ_ADMIN = System Console (สุขภาพระบบ/ความครบถ้วนข้อมูล/งานค้าง/audit), บทบาทอื่น = สรุปงานของตัวเอง (ร้าน/โซน/ศูนย์ผลิต/การเงิน)
- **ภาพรวมผู้บริหาร (Executive Cockpit)** — หน้า `/executive` อ่านอย่างเดียว เปิดมาเห็น "ทุกสาขา (เครือข่าย)" แล้ว drill รายสาขาได้: P&L ย่อ (ขาย−COGS−waste−ค่าใช้จ่าย=กำไรดำเนินงาน), จัดอันดับสาขา + %โตเทียบช่วง, margin รายเมนู, สัดส่วนช่องทาง/หมวด, **Insights แนะนำอัตโนมัติ**, alerts (ใกล้หมด/ขาดสต๊อก/รออนุมัติ), Export
- **ขาย / POS** — ราคาสินค้าปลีก + **Promotion ซื้อ X แถม Y** คำนวณอัตโนมัติ, ตัดสต๊อก
- **ขายส่ง (Wholesale)** — ลูกค้า/ตัวแทน + **ราคาส่ง** + ใบสั่งส่ง (ขายโดยร้าน; บัญชีดูเป็นลูกหนี้)
- **ส่งสินค้า (Dispatch/DO)** — ศูนย์ผลิต → ส่ง (TRANSFER_OUT) → สาขาตรวจรับ (TRANSFER_IN) + จับ variance เป็นสินค้าขนส่ง · รายละเอียดครบ: **ใครสร้าง/ใครส่ง/ใครรับ + รายการสินค้า + ส่วนต่าง** · ตรวจรับกรอกจำนวนจริงรายสินค้า
- **สั่งสินค้า (StockRequest)** — หน้า `/stock-requests`: ร้านสร้างใบสั่งสินค้า (PENDING) → ศูนย์ผลิตอนุมัติเป็นใบส่งสินค้า  หรือปฏิเสธ → ต่อ flow ส่งสินค้า (ร้านสั่งสินค้าจาก hub เองได้ ตามโมเดลจริง) · แสดงผู้สั่ง/ผู้อนุมัติ/เลข DO ที่แปลง
- **การผลิต** — batch ที่ hub หักวัตถุดิบตามสูตร (BOM) + แสดงผู้ผลิต
- **สต๊อก** — แยกสาขา, movement (รวม TRANSFER), ปรับ/stocktake, ใกล้หมดอายุ/ใกล้ขาด
- **สินค้า (Waste)** — ร้าน/hub บันทึกรายการ + เหตุผล + ผู้บันทึก (เข้า P&L)
- **รายจ่าย (Expenses)** — บัญชีบันทึกรายจ่ายรายสาขา (ค่าเช่า/ไฟ/แรง/ขนส่ง) + ผู้บันทึก (เข้า P&L)
- **แดชบอร์ดตามบทบาท** — ร้าน/โซน/ศูนย์ผลิต/การเงิน เห็นสรุปงานของตัวเอง (รวมการ์ดพยากรณ์ "แนะนำผลิตพรุ่งนี้" ที่แดชบอร์ด hub) + **Export Excel** จากแดชบอร์ด
- **แจ้งเตือนตามบทบาท** — แต่ละบทบาทเห็นเฉพาะรายการที่ถึงตัวเอง (กรองด้วย `roles` + ขอบเขตสาขา) + LINE mock
- **ข้อมูลหลัก** — สาขา/แฟรนไชส์ซี/หน่วย/หมวด/ซัพพลายเออร์/วัตถุดิบ/สินค้า(2 ราคา)/สูตร/โปรโมชั่น + **Import Excel** — เมนูนี้แสดงเฉพาะ **ผู้ดูแลระบบ** และ **ฝ่ายผลิต** (ฝ่ายผลิตบันทึกวัตถุดิบ/สินค้า/สูตรได้)
- **จัดการผู้ใช้** — เพิ่ม/แก้ไข/ลบแบบ **soft delete** (พักใช้งาน): บัญชีถูกล็อกอินทันที แต่ข้อมูลอ้างอิงเดิม (ยอดขาย/สต๊อก/audit) ไม่กระทบ · มีแท็บ **พักใช้งาน** + กู้คืน · ฟิลด์บุคลากรครบ (ชื่อ-สกุล, เบอร์โทร, วุฒิการศึกษา, วันที่เริ่ม/วันสิ้นสุด) · สถานะ **ทำงาน / ลาออก / เลิกจ้าง**
- **หน้าผู้ใช้จัดกลุ่มตามสถานที่ (roster)** — ส่วนกลาง → ศูนย์ผลิต → จังหวัด (ผู้จัดการเขตขึ้นก่อน) → แยก sub-group รายร้าน · เรียง ผู้จัดการร้าน → พนักงาน · แถว 1 บรรทัด (ตัวย่อชื่อ, อีเมล, badge บทบาท, เบอร์โทร, สถานะ) · คนที่ "ทำงาน" ใช้จุดเขียวแทนการพิมพ์คำซ้ำ · ปุ่มรวมในเมนู ⋯ ตอน hover · คลิกแถวเปิด panel รายละเอียด (วุฒิ/วันเริ่ม-สิ้นสุด/สิทธิ์บทบาท) · **pagination ไม่ตัดกลุ่ม**
- **ตั้งค่า** — บทบาท/สิทธิ์ (RBAC + outlet scope) + Audit
- **คู่มือใช้งาน** — เอาออกจากแอปแล้ว (ขั้นตอนการทำงาน/การออกแบบทั้งหมดอยู่ใน README + เอกสาร `donut-ops-spec-v2/`)
- **ทุกตารางมี pagination** (10 รายการ/หน้า + ตัวนับ + เลื่อนหน้า)

## ธีม / ดีไซน์

- shadcn/ui **Clean Minimal (mono)** — ใช้สีเฉพาะ semantic (สำเร็จ/เตือน/อันตราย) + accent ชมพู–แดงของแบรนด์ (Low stock dot)
- **Light/Dark** ผ่าน next-themes, ไอคอน lucide ทั้งหมด (ไม่ใช้อิโมจิ)

## ผูกกับ Job Description

ดูตาราง mapping ใน `../donut-ops-spec-v2/01-BRD-SRS.md` (ข้อ 1–9)

## สถานะการทดสอบ

- ✅ `npm run build` ผ่าน (type-check + 16 หน้า + ครบ API)
- ✅ Unit test logic จัดกลุ่มผู้ใช้ **8/8**: ลำดับกลุ่ม (ส่วนกลาง→ศูนย์ผลิต→อุดรธานี→ขอนแก่น), ไม่ตกหล่น/ไม่ซ้ำ 16 คน, ผู้จัดการเขตอยู่หัวกลุ่ม, ทุกร้านเรียง ผู้จัดการร้าน→พนักงาน, แบ่งหน้าไม่ตัดกลุ่ม, แท็บพักใช้งานจัดกลุ่มได้
- ✅ E2E บน Docker **28/28**: GET /users คืนฟิลด์ที่ UI ใช้จัดกลุ่มครบ (province/outletType/outlet/region), PATCH แก้เบอร์, DELETE = soft delete → โผล่แท็บพักใช้งาน, กู้คืน, login chips เป็น "บทบาท · ร้าน", sidebar แสดงชื่อ-สกุล + บทบาท·สถานที่, summary/network/cockpit, export + data scope, แจ้งเตือนรายบทบาท, RBAC 403, ทุกหน้า render 200, `/help` 404
- ✅ E2E **จัดการผู้ใช้ 18/18**: สถานะทำงาน/ลาออก, บัญชีพัก/ลาออกล็อกอินไม่ได้, validate เบอร์/วันที่, ห้ามพักตัวเอง, พักผู้จัดการร้านแล้วตั้งคนใหม่ได้ (กฎนับเฉพาะคนทำงาน), ใช้อีเมลบัญชีที่พัก → 409, กันชนตอนกู้คืน
- ✅ E2E 39/39 บน Docker: login 7 บัญชี, scope ทุกบทบาท, ลูปสั่งสินค้า→อนุมัติ(ปรับจำนวน)→ส่ง→ตรวจรับ(สต๊อก+ถูกต้อง), รายละเอียดใครสร้าง/ส่ง/รับ, รายจ่าย+สินค้า(พร้อมผู้บันทึก), RBAC ใหม่ (hub ไม่มีขายส่ง/เขียนข้อมูลหลักได้, เขตอ่านอย่างเดียว, บัญชีบันทึกรายจ่าย), กติกา admin เดียว/ผู้จัดการ 1 คนต่อร้าน, ทุกหน้า render 200, ตารางทุกหน้ามี pagination
- ✅ ยืนยัน UI ทั้ง Light + Dark ผ่านเบราว์เซอร์จริง
- ✅ `docker compose up` รันได้ (seed อัตโนมัติ)

## โครงสร้าง

```
prisma/        schema v2 + seed + wait-db/seed-check
src/lib/       prisma, auth, rbac, api, crud, stock, pricing, promo, dispatch, forecast, notify, audit, scope, utils, client
src/components/ui/   shadcn primitives (button/card/input/select/dialog/tabs/table/badge/...)
src/components/      AppShell, CrudTable, RecipeModal, ImportPanel, Pager, mode-toggle, providers
src/app/(auth)/login · (dashboard)/{executive,pos,dispatch,stock-requests,wholesale,production,stock,waste,expenses,master,promotions,audit,settings,notifications,help}
src/app/api/v1/      REST handlers (ตรวจ RBAC + outlet scope ทุกตัว)
```

## เอกสาร SDLC

`../donut-ops-spec-v2/` (01–06) ผ่าน gate → โค้ดชุดนี้
