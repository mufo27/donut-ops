# 01 — BRD / SRS (v2)
## โปรเจกต์: DonutOps — ระบบบริหารเครือข่ายสาขาและศูนย์ผลิต (ผลิตกลาง–กระจาย–ขายปลีก/ส่ง)

> ปรับจาก v1 (ร้านเดี่ยว) → v2 ให้ตรง **business model จริงของ Daily Donuts / เดลี่ โดน่าท์ ฟู้ด แอนด์ เบฟเวอเรจ**
> ตำแหน่งเป้าหมาย: **เจ้าหน้าที่พัฒนาระบบงานและบริหารจัดการข้อมูล**

---

## 1. Business Requirement (BRD)

### 1.1 โมเดลธุรกิจจริง (จากการค้นคว้า)
Daily Donuts เป็น **ธุรกิจแฟรนไชส์** ไม่ใช่เชนที่บริษัท owns ทุกสาขา ประกอบด้วย
- **รูปแบบจุดขาย (Outlet)**: คีออส (ลงทุนต่ำ พื้นที่น้อย), Shop (ร้าน), EXTRA (ครบทุกรส/แพ็กเกจใหญ่), และ **ศูนย์ผลิตประจำจังหวัด (Production Hub)** — ลงทุนผลิตจังหวัดละ 1 สาขา
- **Supply chain แบบ Hub-and-spoke**: ศูนย์ผลิตทำโดนัท **สดใหม่ทุกวัน** แล้ว **ส่งสินค้ารายวัน** ให้คีออส/ร้าน/ตัวแทนในเขต
- **2 ช่องทางรายได้**: (ก) **ขายปลีก** หน้าร้าน ชิ้นละ ~10฿ + โปร "ซื้อ 10 แถม 1" / set DIY (ข) **ขายส่ง/B2B** แพ็คใหญ่ ราคาส่ง สำหรับงานเลี้ยง/ปาร์ตี้/ตัวแทน
- **สินค้า**: เน้น **โดนัท** เป็นหลัก (ระบบนี้จำลองเฉพาะกลุ่มโดนัท — ตัดเครื่องดื่มออก)
- **จุดขาย**: สดใหม่ ไม่ค้างคืน ไม่ค้างวัน / ไม่มีไขมันทรานส์ → **waste + shelf-life คือ pain point อันดับหนึ่ง**

### 1.2 ปัญหาที่ต้องแก้ (Pain points ของแฟรนไซส์เครือข่าย)
- ศูนย์ผลิตวางแผน "ผลิตเท่าไร/ส่งสาขาไหนกี่ชิ้น" จากความรู้สึก → ผลิตเกิน (waste) หรือส่งไม่พอ (เสียโอกาสขาย)
- ข้อมูลกระจัดกระจายระหว่าง HQ–ศูนย์ผลิต–สาขา–ตัวแทน ไม่มีภาพรวมเครือข่าย
- คุม shelf-life/สินค้ารายสาขาไม่ได้ (ของสดค้างคืน = ขาดทุน + กระทบแบรนด์)
- ราคาปลีก/ส่ง + โปรโมชั่น คำนวณด้วยมือผิดพลาดได้ง่าย
- การส่งสินค้า (dispatch) ระหว่าง hub→สาขา ไม่มีหลักฐาน/ตรวจรับ ทำให้สต๊อกไม่ตรง

### 1.3 วัตถุประสงค์
1. เป็น **ระบบหลังบ้านกลางของเครือข่ายแฟรนไชส์** จัดการ master (franchisee/outlet/สินค้า/วัตถุดิบ/สูตร)
2. รองรับ flow **ผลิตที่ hub → ส่งสินค้า (dispatch) → สาขาได้รับ → ขาย** พร้อมตรวจรับและ trace
3. รองรับ **ขายปลีก (POS + promo)** และ **ขายส่ง/B2B (ราคา tier)** ในระบบเดียว
4. ให้ **Dashboard แยกบทบาท** ทั้งมุมมอง HQ เครือข่าย / ฝ่ายผลิต (hub) / ผู้จัดการร้าน / พนักงานประจำร้าน / บัญชี
5. **พยากรณ์ดีมานด์รายวัน** รวมจากคำขอส่งสินค้าสาขา + ยอดขาย เพื่อวางแผนผลิต/จัดซื้อ (ลด waste)
6. แจ้งเตือนอัตโนมัติ + รายงาน export + คู่มือ (ตาม JD)

### 1.4 ขอบเขต
**In scope (v2):** Franchisee/Outlet master, วัตถุดิบ/สินค้า/สูตร(BOM), ซัพพลายเออร์, จัดซื้อ(hub), สต๊อกแยก outlet + movement + **TRANSFER**, **Production at hub**, **Dispatch hub→outlet (ส่ง/รับของ)**, **ขายปลีก POS + Promotion**, **ขายส่ง/B2B + ราคา tier + Customer**, Waste, Expense, Forecast (ดีมานด์รวม), Reports + **HQ network view**, Export, RBAC, Notification, Import Excel, คู่มือ
**Out of scope (เฟส portfolio):** ระบบ royalty/ค่าแฟรนไชส์เต็มรูปแบบ, บัญชี GL/ภาษี, payroll, mobile native, payment gateway จริง, GPS/route optimization

### 1.5 ผู้มีส่วนได้เสีย
HQ (เจ้าของแบรนด์/ผู้บริหาร) · ผู้จัดการเขต (Network Manager) · ฝ่ายผลิต (hub) · แฟรนไชส์ซี (เจ้าของธุรกิจ) · ผู้จัดการร้าน (1 คน/ร้าน) · พนักงานประจำร้าน · บัญชี · ตัวแทนขายส่ง

### 1.6 เกณฑ์ความสำเร็จ (Acceptance / KPI)
- สร้าง franchisee + outlet (ระบุ type + hub ที่สังกัด) ได้
- ผลิต batch ที่ hub → สร้างใบส่งสินค้า  → สาขาตรวจรับ → สต๊อกย้ายถูกต้อง (hub OUT / outlet IN) ผ่าน transaction เดียว
- เปิดขายปลีก POS ใช้ราคาปลีก + โปร "ซื้อ 10 แถม 1" คำนวณถูก / เปิดใบสั่งขายส่งใช้ราคาส่ง+ลูกค้า
- Forecast แนะนำ "พรุ่งนี้ hub ควรผลิตเท่าไร (แยกรายสินค้า) + ควรสั่งวัตถุดิบเท่าไร" จากดีมานด์รวม
- HQ Dashboard เห็น waste รายสาขา/สาขาที่สต๊อกเสี่ยงขาด/ยอดขายรวมเครือข่าย
- Import Excel + Export รายงานได้
- รันทั้งระบบด้วย `docker compose up` คำสั่งเดียว

---

## 2. Software Requirement (SRS)

### 2.1 โมดูลหลัก (map กับ JD 9 ข้อ)
| # | JD | โมดูลใน DonutOps v2 |
|---|---|---|
| 1 | วิเคราะห์ process แต่ละแผนก | workflow แฟรนไชส์จริง: จัดซื้อ(hub) → ผลิต(hub) → ส่งสินค้า → สาขาขาย/รับ → รายงาน HQ |
| 2 | ออกแบบระบบ ลดขั้นตอน | auto stock-deduct, **dispatch ตรวจรับอัตโนมัติ**, import Excel, ฟอร์มเดียวจบ |
| 3 | จัดการฐานข้อมูล | Prisma + PostgreSQL, outlet/franchisee/customer master, transaction, audit |
| 4 | วิเคราะห์ข้อมูล + รายงาน | รายงานกำไร/waste/ขายส่ง-ปลีก + **forecast ดีมานด์รวม** + export |
| 5 | Dashboard แต่ละแผนก | แยกบทบาท + **มุมมอง HQ เครือข่าย** + แจ้งเตือน proactive |
| 6 | เครื่องมือสนับสนุนงาน | POS+promo, ราคาส่ง, stock alert, ต้นทุน/ชิ้น, forecast |
| 7 | ประสานงาน/แก้ปัญหา | สถานะ DO/PO + ตรวจรับ + อนุมัติ |
| 8 | คู่มือ/เอกสาร | in-app help + README + เอกสาร SDLC ชุดนี้ |
| 9 | ติดตาม/ประเมินผล | audit log + KPI เครือข่าย + backlog |

### 2.2 บทบาท & สิทธิ์ (RBAC v2)
- **HQ_ADMIN** (คนเดียว) — ตั้งค่าระบบ, จัดการ franchisee/outlet/ผู้ใช้, เห็นทุกข้อมูลเครือข่าย, System Console
- **EXECUTIVE (ผู้บริหาร)** — cockpit รายงานภาพรวมทั้งเครือข่าย + drill รายสาขา (อ่านอย่างเดียว)
- **NETWORK_MANAGER (ผู้จัดการเครือข่าย)** — ดู HQ dashboard ตาม region/จังหวัดที่ดูแล, อนุมัติ PO/DO, รายงานโซน
- **HUB_PRODUCTION (ศูนย์ผลิต)** — จัดซื้อ(hub), ผลิต batch, รับใบขอสินค้า→แปลงเป็น DO→ส่ง, สินค้า (ระดับเครือข่าย)
- **STORE_MANAGER (ผู้จัดการร้าน)** — ดูแลร้านที่ตนประจำ (1 คน/ร้าน): **ขอสินค้าจาก hub**, รับของ ตรวจรับ, ขายปลีก+ขายส่ง, เช็ค/นับสต๊อก, waste, รายงานร้าน
- **CASHIER** — POS ขายปลีก, รับใบสั่งส่ง(รับสินค้า) — ล็อก 1 สาขา
- **ACCOUNTANT** — read รายงานต้นทุน/กำไร/ขายส่ง + ค่าใช้จ่าย (ทั้งเครือข่าย)

(Permission matrix เต็ม → ไฟล์ 02)

### 2.3 Functional Requirements (สรุป)
- **FR-FRAN**: franchisee, outlet (type=KIOSK|SHOP|EXTRA|PRODUCTION_HUB, hubId สังกัด), พื้นที่/จังหวัด/region
- **FR-MASTER**: หน่วย, หมวดหมู่, ซัพพลายเออร์, วัตถุดิบ, สินค้า (ราคาปลีก+ส่ง) + **import Excel**
- **FR-RECIPE**: สูตร BOM ต่อสินค้า + COGS/ชิ้น
- **FR-PURCHASE**: PO (เฉพาะ hub) → อนุมัติ → รับของ (stock IN)
- **FR-STOCK**: สต๊อกแยก outlet, movement (IN/OUT/ADJUST/WASTE/PRODUCE_IN/**TRANSFER_OUT/TRANSFER_IN**), stocktake, alert
- **FR-PRODUCE**: ผลิต batch ที่ hub (หักวัตถุดิบ + เพิ่มสินค้าที่ hub)
- **FR-DISPATCH**: สร้าง DO (hub→outlet) → ส่ง (hub OUT) → สาขาตรวจรับ (outlet IN) + trace
- **FR-STOCKREQ**: สาขาสร้าง **ใบขอสินค้า (StockRequest)** → hub แปลงเป็น DO(DRAFT)/ปฏิเสธ → ต่อ flow ส่งสินค้า (ร้านสั่งเองได้ ตามโมเดลจริง)
- **FR-SALE-RETAIL**: POS ราคาสินค้าปลีก + **Promotion** (buy-x-get-y/set/%) + ตัดสต๊อก outlet + ใบเสร็จ
- **FR-SALE-WHOLESALE**: ใบสั่งขายส่งให้ Customer (ราคาส่ง) + ตัดสต๊อก + สถานะ
- **FR-WASTE / FR-EXPENSE**: สินค้า (ราย outlet) + ค่าใช้จ่าย
- **FR-FORECAST**: ดีมานด์รวม (คำขอส่งสินค้าสาขา + ยอดขาย + ขายส่ง) → แนะนำผลิตที่ hub + สั่งวัตถุดิบ
- **FR-REPORT**: รายงาน + **HQ network view** + export Excel/PDF
- **FR-NOTIFY**: แจ้งเตือน (low stock / expiring / DO pending / forecast) + LINE mock
- **FR-AUTH**: login, RBAC, audit

### 2.4 Non-Functional Requirements
- usability: **shadcn/ui + Tailwind (clean minimal, Light/Dark, ไอคอน Lucide)**, responsive (แท็บเล็ตหน้าร้าน/คีออส)
- performance: HQ dashboard โหลด < 2s ที่ ~50 outlets × 90 วัน
- data integrity: dispatch/ขาย/ผลิต อยู่ใน `$transaction`, ห้ามสต๊อกติดลบ, ตรวจรับครบ
- security: hash password, session, ตรวจสิทธิ์ทุก endpoint + scope ข้อมูลตาม outlet ของผู้ใช้
- maintainability: TypeScript, แยกชั้น, seed เล่าเรื่อง, ตั้งค่าได้ใน 10 นาที
- deploy: Docker Compose (app + postgres), รันคำสั่งเดียว

---

## 3. Assumptions / Notes
- ระบบ single-tenant ของ "เจ้าของแบรนด์ Daily Donuts" ที่บริหารเครือข่ายแฟรนไชส์ (ไม่ใช่แพลตฟอร์มแฟรนไชส์หลายแบรนด์)
- สินค้าพร้อมขายมาจาก hub เป็นหลัก (model hub-and-spoke); คีออส/ร้านรับของไปขาย ไม่ได้ผลิตเอง (แต่ระบบรองรับให้ shop ผลิตเองได้ถ้าตั้ง hubId ตัวเอง)
- ใช้ seed จำลอง: 1 hub + หลาย outlet (คีออส/ร้าน) + ตัวแทนขายส่ง + ยอดขาย/ส่งย้อนหลัง ให้ dashboard/forecast มีเรื่องเล่า
- เป้าหมาย = โชว์ว่าเข้าใจ business model จริง + demo ได้ ไม่ใช่ production องค์กร
