# รายการตรวจ BranchFlow

ตรวจ API v1 ตามคู่ HTTP method และเส้นทาง รวม 115 คู่จาก 82 ไฟล์ อีกหนึ่งไฟล์คือ [NextAuth](<../src/app/api/auth/[...nextauth]/route.ts>) ซึ่งใช้ GET และ POST ร่วมกันสำหรับการเข้าสู่ระบบและอ่าน session ทดสอบผ่านการลงชื่อเข้าใช้ชุดข้อมูลจำลองและเปิดหน้าที่ต้องมี session ไม่ได้นับทุก action ภายใน NextAuth เป็น API v1

ตรวจ UI ตามไฟล์ TSX ทั้ง 63 ไฟล์ รวมหน้าจอ layout ตัวประกอบย่อยและ UI primitives เลขบรรทัดอิงโค้ดขณะตรวจ ชื่อในตารางมาจากการอ่านโครงสร้าง TypeScript ของฟังก์ชัน ตัวแปร component และตัวห่อ Radix ที่ประกาศในไฟล์

## API

คอลัมน์สิทธิ์ระบุเงื่อนไขหลักของ handler หรือ CRUD ที่ใช้ร่วมกัน การตรวจสาขา สถานะเอกสารและเงื่อนไขเพิ่มเติมขึ้นกับคำขอ การเรียกสำเร็จหนึ่งครั้งไม่ได้ยืนยันทุกบทบาท ทุกสถานะ หรือทุกเส้นทางข้อผิดพลาด

| วิธี | ไฟล์และบรรทัด | สิทธิ์หลัก | จุดตรวจของเส้นทาง |
| --- | --- | --- | --- |
| GET | [/api/v1/admin/console](<../src/app/api/v1/admin/console/route.ts>) L7 | admin.view | สรุปงานระบบ แยกจากคิวปฏิบัติการ |
| GET | [/api/v1/audit-logs](<../src/app/api/v1/audit-logs/route.ts>) L4 | audit.read | เทียบกิจกรรมการขายระหว่างผู้จัดการสองเขต |
| PUT | [/api/v1/categories/[id]](<../src/app/api/v1/categories/[id]/route.ts>) L10 | master.write | ชื่อหมวดต้องไม่ว่าง สร้าง แก้ และลบข้อมูลจำลอง |
| DELETE | [/api/v1/categories/[id]](<../src/app/api/v1/categories/[id]/route.ts>) L11 | master.delete | ชื่อหมวดต้องไม่ว่าง สร้าง แก้ และลบข้อมูลจำลอง |
| GET | [/api/v1/categories](<../src/app/api/v1/categories/route.ts>) L12 | master.read | ชื่อหมวดต้องไม่ว่าง สร้าง แก้ และลบข้อมูลจำลอง |
| POST | [/api/v1/categories](<../src/app/api/v1/categories/route.ts>) L13 | master.write | ชื่อหมวดต้องไม่ว่าง สร้าง แก้ และลบข้อมูลจำลอง |
| PUT | [/api/v1/customers/[id]](<../src/app/api/v1/customers/[id]/route.ts>) L10 | wholesale.write | วงเงิน กลุ่มลูกค้า และชนิดราคาขายส่ง |
| DELETE | [/api/v1/customers/[id]](<../src/app/api/v1/customers/[id]/route.ts>) L11 | wholesale.write | วงเงิน กลุ่มลูกค้า และชนิดราคาขายส่ง |
| GET | [/api/v1/customers](<../src/app/api/v1/customers/route.ts>) L12 | wholesale.read | วงเงิน กลุ่มลูกค้า และชนิดราคาขายส่ง |
| POST | [/api/v1/customers](<../src/app/api/v1/customers/route.ts>) L13 | wholesale.write | วงเงิน กลุ่มลูกค้า และชนิดราคาขายส่ง |
| PATCH | [/api/v1/dispatch/[id]/dispatch](<../src/app/api/v1/dispatch/[id]/dispatch/route.ts>) L8 | dispatch.write | ส่งพร้อมกันได้เพียงครั้งเดียว ตรวจรอบที่ผูกใบส่ง |
| POST | [/api/v1/dispatch/[id]/receive](<../src/app/api/v1/dispatch/[id]/receive/route.ts>) L15 | dispatch.receive | ตรวจจำนวนรับครบทุกบรรทัด ไม่ซ้ำ ไม่เกินส่ง และยอดล็อตตรงกัน |
| GET | [/api/v1/dispatch/[id]](<../src/app/api/v1/dispatch/[id]/route.ts>) L4 | dispatch.read | ตรวจสิทธิ์ทั้งขาส่งและขารับ |
| GET | [/api/v1/dispatch](<../src/app/api/v1/dispatch/route.ts>) L8 | dispatch.read | คลังกับปลายทางตรงกัน จำนวนบวก รหัสสินค้าไม่ซ้ำ |
| POST | [/api/v1/dispatch](<../src/app/api/v1/dispatch/route.ts>) L84 | dispatch.write | คลังกับปลายทางตรงกัน จำนวนบวก รหัสสินค้าไม่ซ้ำ |
| GET | [/api/v1/expenses](<../src/app/api/v1/expenses/route.ts>) L8 | expense.read | กรองเขตและเวลาไทย ตรวจจำนวน เหตุผล และวันที่ไม่ถูกต้อง |
| POST | [/api/v1/expenses](<../src/app/api/v1/expenses/route.ts>) L59 | expense.write | กรองเขตและเวลาไทย ตรวจจำนวน เหตุผล และวันที่ไม่ถูกต้อง |
| GET | [/api/v1/forecast/purchase](<../src/app/api/v1/forecast/purchase/route.ts>) L7 | forecast.read | ตรวจ DC ตามสิทธิ์และจำนวนวันก่อนพยากรณ์ |
| GET | [/api/v1/forecast/replenishment](<../src/app/api/v1/forecast/replenishment/route.ts>) L5 | forecast.read | ตรวจสาขาที่เลือกหรือสาขาประจำ |
| PUT | [/api/v1/franchisees/[id]](<../src/app/api/v1/franchisees/[id]/route.ts>) L3 | franchise.write | ตรวจชื่อ สัดส่วน ค่าวงเงิน และวันสิ้นสุด |
| DELETE | [/api/v1/franchisees/[id]](<../src/app/api/v1/franchisees/[id]/route.ts>) L4 | franchise.write | ตรวจชื่อ สัดส่วน ค่าวงเงิน และวันสิ้นสุด |
| GET | [/api/v1/franchisees](<../src/app/api/v1/franchisees/route.ts>) L3 | franchise.read | ตรวจชื่อ สัดส่วน ค่าวงเงิน และวันสิ้นสุด |
| POST | [/api/v1/franchisees](<../src/app/api/v1/franchisees/route.ts>) L4 | franchise.write | ตรวจชื่อ สัดส่วน ค่าวงเงิน และวันสิ้นสุด |
| POST | [/api/v1/import/[type]](<../src/app/api/v1/import/[type]/route.ts>) L28 | master.write | ทดสอบ XLSX จากแม่แบบ ตรวจชนิดและไฟล์อ่านไม่ได้ |
| GET | [/api/v1/import/jobs](<../src/app/api/v1/import/jobs/route.ts>) L4 | master.write | ติดตามงานและจำนวนแถวผิดพลาด |
| GET | [/api/v1/import/template/[type]](<../src/app/api/v1/import/template/[type]/route.ts>) L19 | master.write | โหลดแม่แบบสินค้าแล้วส่งไฟล์กลับเข้าระบบทดสอบ |
| POST | [/api/v1/notifications/[id]/read](<../src/app/api/v1/notifications/[id]/read/route.ts>) L5 | session | ตรวจสิทธิ์เห็นรายการก่อนบันทึกการอ่าน |
| POST | [/api/v1/notifications/read-all](<../src/app/api/v1/notifications/read-all/route.ts>) L5 | session | จำกัดเฉพาะรายการที่ผู้ใช้นั้นเห็น |
| GET | [/api/v1/notifications](<../src/app/api/v1/notifications/route.ts>) L5 | session | ตรวจผู้รับตามรายบุคคล บทบาท และสาขา |
| GET | [/api/v1/notifications/unread-count](<../src/app/api/v1/notifications/unread-count/route.ts>) L5 | session | ใช้เงื่อนไขผู้รับเดียวกับรายการ |
| GET | [/api/v1/openapi](<../src/app/api/v1/openapi/route.ts>) L6 | HQ_ADMIN | ตรวจเอกสารเฉพาะแอดมินและโครงสร้าง paths |
| PUT | [/api/v1/outlets/[id]](<../src/app/api/v1/outlets/[id]/route.ts>) L10 | franchise.write | ตรวจสาขาเปิดปิด ค่าอ้างอิงและการจำกัดสาขา |
| DELETE | [/api/v1/outlets/[id]](<../src/app/api/v1/outlets/[id]/route.ts>) L11 | franchise.write | ตรวจสาขาเปิดปิด ค่าอ้างอิงและการจำกัดสาขา |
| GET | [/api/v1/outlets/dispatchable](<../src/app/api/v1/outlets/dispatchable/route.ts>) L7 | session | ตรวจปลายทางของ DC และร้านที่อยู่ในขอบเขต |
| GET | [/api/v1/outlets/hubs](<../src/app/api/v1/outlets/hubs/route.ts>) L4 | session | ตรวจ DC ของเจ้าหน้าที่ประจำคลัง |
| GET | [/api/v1/outlets/mine](<../src/app/api/v1/outlets/mine/route.ts>) L5 | session | เทียบชุดสาขาที่เปิดอยู่ทั้งเจ็ดบทบาท |
| GET | [/api/v1/outlets](<../src/app/api/v1/outlets/route.ts>) L12 | franchise.read | ตรวจสาขาเปิดปิด ค่าอ้างอิงและการจำกัดสาขา |
| POST | [/api/v1/outlets](<../src/app/api/v1/outlets/route.ts>) L13 | franchise.write | ตรวจสาขาเปิดปิด ค่าอ้างอิงและการจำกัดสาขา |
| GET | [/api/v1/permissions](<../src/app/api/v1/permissions/route.ts>) L4 | user.read | เทียบรายการสิทธิ์กับฟอร์มผู้ดูแล |
| PUT | [/api/v1/products/[id]](<../src/app/api/v1/products/[id]/route.ts>) L25 | master.write | ตรวจ SKU หมวด ราคา และการตัดราคาทุนตามสิทธิ์ |
| DELETE | [/api/v1/products/[id]](<../src/app/api/v1/products/[id]/route.ts>) L26 | master.delete | ตรวจ SKU หมวด ราคา และการตัดราคาทุนตามสิทธิ์ |
| GET | [/api/v1/products/lookup](<../src/app/api/v1/products/lookup/route.ts>) L5 | master.read | ค้นหาด้วยบาร์โค้ด ตรวจสถานะสินค้าและสิทธิ์ต้นทุน |
| GET | [/api/v1/products](<../src/app/api/v1/products/route.ts>) L28 | master.read | ตรวจ SKU หมวด ราคา และการตัดราคาทุนตามสิทธิ์ |
| POST | [/api/v1/products](<../src/app/api/v1/products/route.ts>) L29 | master.write | ตรวจ SKU หมวด ราคา และการตัดราคาทุนตามสิทธิ์ |
| PUT | [/api/v1/promotions/[id]](<../src/app/api/v1/promotions/[id]/route.ts>) L10 | master.write | ตรวจช่วงเริ่มและสิ้นสุด รวมการสลับสถานะ |
| DELETE | [/api/v1/promotions/[id]](<../src/app/api/v1/promotions/[id]/route.ts>) L11 | master.delete | ตรวจช่วงเริ่มและสิ้นสุด รวมการสลับสถานะ |
| POST | [/api/v1/promotions/preview](<../src/app/api/v1/promotions/preview/route.ts>) L12 | sales.read | ตรวจช่วงเวลาและราคาเดียวกับขายจริง สินค้าปิดหรือไม่มีคืน 404 |
| GET | [/api/v1/promotions](<../src/app/api/v1/promotions/route.ts>) L11 | master.read | ตรวจช่วงเริ่มและสิ้นสุด รวมการสลับสถานะ |
| POST | [/api/v1/promotions](<../src/app/api/v1/promotions/route.ts>) L12 | master.write | ตรวจช่วงเริ่มและสิ้นสุด รวมการสลับสถานะ |
| PATCH | [/api/v1/purchase-orders/[id]/approve](<../src/app/api/v1/purchase-orders/[id]/approve/route.ts>) L9 | purchase.approve | เขต ผู้อนุมัติ ผู้สร้าง และการอนุมัติซ้อน |
| POST | [/api/v1/purchase-orders/[id]/receive](<../src/app/api/v1/purchase-orders/[id]/receive/route.ts>) L23 | purchase.receive | รับล็อตบางจำนวนและกันรับซ้ำใน transaction |
| GET | [/api/v1/purchase-orders/[id]](<../src/app/api/v1/purchase-orders/[id]/route.ts>) L6 | purchase.read | ตรวจสาขาก่อนดูและยกเลิกตามสถานะเดิม |
| PATCH | [/api/v1/purchase-orders/[id]](<../src/app/api/v1/purchase-orders/[id]/route.ts>) L35 | purchase.write | ตรวจสาขาก่อนดูและยกเลิกตามสถานะเดิม |
| GET | [/api/v1/purchase-orders](<../src/app/api/v1/purchase-orders/route.ts>) L10 | purchase.read | ตรวจคลังและราคาซื้อที่ใช้ตอนสร้าง PO |
| POST | [/api/v1/purchase-orders](<../src/app/api/v1/purchase-orders/route.ts>) L57 | purchase.write | ตรวจคลังและราคาซื้อที่ใช้ตอนสร้าง PO |
| POST | [/api/v1/replenishment/generate](<../src/app/api/v1/replenishment/generate/route.ts>) L22 | replenishment.write | ตรวจคำขอค้างเมื่อสร้างพร้อมกัน |
| PUT | [/api/v1/replenishment/rules/[id]](<../src/app/api/v1/replenishment/rules/[id]/route.ts>) L13 | replenishment.write | ตรวจค่าใหม่ร่วมกับค่าเดิมและขอบเขตก่อนลบ |
| DELETE | [/api/v1/replenishment/rules/[id]](<../src/app/api/v1/replenishment/rules/[id]/route.ts>) L39 | replenishment.write | ตรวจค่าใหม่ร่วมกับค่าเดิมและขอบเขตก่อนลบ |
| GET | [/api/v1/replenishment/rules](<../src/app/api/v1/replenishment/rules/route.ts>) L7 | replenishment.read | ตรวจ min/max และขอบเขตร้าน |
| POST | [/api/v1/replenishment/rules](<../src/app/api/v1/replenishment/rules/route.ts>) L46 | replenishment.write | ตรวจ min/max และขอบเขตร้าน |
| GET | [/api/v1/replenishment/suggest](<../src/app/api/v1/replenishment/suggest/route.ts>) L8 | replenishment.read | ตรวจวันย้อนหลังและระยะเติมไม่ติดลบ |
| GET | [/api/v1/reports/executive](<../src/app/api/v1/reports/executive/route.ts>) L29 | executive.read | ตรวจช่วงเวลาไทย ช่วงเปรียบเทียบ ตัวกรอง และคีย์แคช |
| GET | [/api/v1/reports/expiring](<../src/app/api/v1/reports/expiring/route.ts>) L7 | cost.read | ล็อตที่ยังไม่หมดอายุ เขต สาขา และมูลค่าต้นทุน |
| POST | [/api/v1/reports/export](<../src/app/api/v1/reports/export/route.ts>) L10 | report.export | เทียบ Excel กับบัญชี เก็บสาขาปิดที่มีรายการ |
| GET | [/api/v1/reports/finance](<../src/app/api/v1/reports/finance/route.ts>) L4 | finance.read | ทดสอบรหัสสาขา สถานะปิด และช่องทางขายส่ง |
| GET | [/api/v1/reports/network](<../src/app/api/v1/reports/network/route.ts>) L13 | report.read | ตรวจช่วงวันที่ผิดรูปแบบ เขต และคีย์แคช |
| GET | [/api/v1/reports/products-performance](<../src/app/api/v1/reports/products-performance/route.ts>) L7 | executive.read | ช่วงวันไทย สาขา ช่องทาง และต้นทุนต่อสินค้า |
| GET | [/api/v1/reports/purchase-by-supplier](<../src/app/api/v1/reports/purchase-by-supplier/route.ts>) L5 | cost.read | รวมใบรับแล้วตามรหัสผู้ขาย ไม่ปะปนชื่อซ้ำ |
| GET | [/api/v1/reports/sales-trend](<../src/app/api/v1/reports/sales-trend/route.ts>) L13 | report.read | กรองเวลา เขต ช่องทาง และจัดวันตามเวลาไทย |
| GET | [/api/v1/reports/summary](<../src/app/api/v1/reports/summary/route.ts>) L13 | report.read | ตรวจขอบเขต แคชแยกสิทธิ์ และวันเริ่มต้น |
| GET | [/api/v1/reports/warehouse](<../src/app/api/v1/reports/warehouse/route.ts>) L6 | executive.read | ตรวจ DC ในสิทธิ์และปฏิเสธจำนวนวันที่ผิดรูปแบบ |
| PATCH | [/api/v1/roles/[id]](<../src/app/api/v1/roles/[id]/route.ts>) L25 | user.write | แก้และลบบทบาทจำลอง ตรวจข้อจำกัดบทบาทระบบ |
| DELETE | [/api/v1/roles/[id]](<../src/app/api/v1/roles/[id]/route.ts>) L128 | user.write | แก้และลบบทบาทจำลอง ตรวจข้อจำกัดบทบาทระบบ |
| GET | [/api/v1/roles](<../src/app/api/v1/roles/route.ts>) L23 | user.read | ตรวจสิทธิ์ที่ระบุและข้อมูลบทบาทใหม่ |
| POST | [/api/v1/roles](<../src/app/api/v1/roles/route.ts>) L48 | user.write | ตรวจสิทธิ์ที่ระบุและข้อมูลบทบาทใหม่ |
| POST | [/api/v1/sales/[id]/void](<../src/app/api/v1/sales/[id]/void/route.ts>) L9 | sales.void | ตรวจเหตุผล ผู้ขาย กะเปิด และการคืนล็อตเดิม |
| POST | [/api/v1/sales](<../src/app/api/v1/sales/route.ts>) L28 | sales.write / wholesale.write | ตรวจยอด กะ บิลซ้ำ แข่งซื้อชิ้นสุดท้าย และประวัติแคชเชียร์ |
| GET | [/api/v1/sales](<../src/app/api/v1/sales/route.ts>) L158 | sales.read / wholesale.read | ตรวจยอด กะ บิลซ้ำ แข่งซื้อชิ้นสุดท้าย และประวัติแคชเชียร์ |
| GET | [/api/v1/shifts](<../src/app/api/v1/shifts/route.ts>) L24 | shift.read | เปิดกะ รับจ่ายเงินสด ปิดซ้ำ และอนุมัติแยกบุคคล |
| POST | [/api/v1/shifts](<../src/app/api/v1/shifts/route.ts>) L95 | sales.write | เปิดกะ รับจ่ายเงินสด ปิดซ้ำ และอนุมัติแยกบุคคล |
| POST | [/api/v1/stock-requests/[id]/convert](<../src/app/api/v1/stock-requests/[id]/convert/route.ts>) L20 | stockrequest.review | ตรวจคลัง สถานะ สินค้าที่อนุมัติ และสร้างใบส่งใน transaction |
| POST | [/api/v1/stock-requests/[id]/reject](<../src/app/api/v1/stock-requests/[id]/reject/route.ts>) L6 | stockrequest.review | ตรวจสถานะและผู้รับผิดชอบก่อนปฏิเสธ |
| PATCH | [/api/v1/stock-requests/[id]](<../src/app/api/v1/stock-requests/[id]/route.ts>) L6 | stockrequest.write | ร้านยกเลิกได้เฉพาะใบที่รอพิจารณา |
| GET | [/api/v1/stock-requests](<../src/app/api/v1/stock-requests/route.ts>) L9 | stockrequest.read | ตรวจร้านที่ขอ DC และรายการสินค้าซ้ำ |
| POST | [/api/v1/stock-requests](<../src/app/api/v1/stock-requests/route.ts>) L82 | stockrequest.write | ตรวจร้านที่ขอ DC และรายการสินค้าซ้ำ |
| POST | [/api/v1/stock/adjust](<../src/app/api/v1/stock/adjust/route.ts>) L18 | stock.adjust | ล็อกเมื่อตั้งยอด ตรวจเหตุผล และการปรับพร้อมกัน |
| GET | [/api/v1/stock/expiring](<../src/app/api/v1/stock/expiring/route.ts>) L7 | stock.read | ตรวจช่วงเวลาและล็อตขายได้ |
| GET | [/api/v1/stock/lots](<../src/app/api/v1/stock/lots/route.ts>) L6 | lot.read | ตรวจลำดับ FEFO ยอดศูนย์ และการแสดงต้นทุน |
| GET | [/api/v1/stock/movements](<../src/app/api/v1/stock/movements/route.ts>) L5 | stock.read | ตรวจสาขาและตัวกรองประวัติ |
| GET | [/api/v1/stock](<../src/app/api/v1/stock/route.ts>) L6 | stock.read | เปรียบเทียบยอดสินค้าและล็อตหลังทำธุรกรรม |
| GET | [/api/v1/suppliers/[id]/products](<../src/app/api/v1/suppliers/[id]/products/route.ts>) L7 | master.read + cost.read | แยกผู้บันทึกราคาจากผู้มีสิทธิ์อ่านต้นทุน |
| PUT | [/api/v1/suppliers/[id]/products](<../src/app/api/v1/suppliers/[id]/products/route.ts>) L50 | master.write | แยกผู้บันทึกราคาจากผู้มีสิทธิ์อ่านต้นทุน |
| PUT | [/api/v1/suppliers/[id]](<../src/app/api/v1/suppliers/[id]/route.ts>) L10 | master.write | ตรวจข้อมูลผู้ติดต่อและระยะส่ง |
| DELETE | [/api/v1/suppliers/[id]](<../src/app/api/v1/suppliers/[id]/route.ts>) L11 | master.delete | ตรวจข้อมูลผู้ติดต่อและระยะส่ง |
| GET | [/api/v1/suppliers](<../src/app/api/v1/suppliers/route.ts>) L12 | master.read | ตรวจข้อมูลผู้ติดต่อและระยะส่ง |
| POST | [/api/v1/suppliers](<../src/app/api/v1/suppliers/route.ts>) L13 | master.write | ตรวจข้อมูลผู้ติดต่อและระยะส่ง |
| PATCH | [/api/v1/trips/[id]/cancel](<../src/app/api/v1/trips/[id]/cancel/route.ts>) L6 | trip.write | ยืนยันสถานะก่อนถอดใบส่งใน transaction เดียว |
| POST | [/api/v1/trips/[id]/complete](<../src/app/api/v1/trips/[id]/complete/route.ts>) L7 | trip.write | จบรอบเมื่อไม่มีใบส่งค้างตรวจรับ |
| POST | [/api/v1/trips/[id]/depart](<../src/app/api/v1/trips/[id]/depart/route.ts>) L7 | trip.write | ตรวจใบส่งเปลี่ยนระหว่างรอและ rollback เมื่อของไม่พอ |
| GET | [/api/v1/trips/[id]](<../src/app/api/v1/trips/[id]/route.ts>) L28 | trip.read | ตรวจใบส่งปลายทาง และทดสอบแย่งใบเดียวกันระหว่างสองรอบ |
| PATCH | [/api/v1/trips/[id]](<../src/app/api/v1/trips/[id]/route.ts>) L71 | trip.write | ตรวจใบส่งปลายทาง และทดสอบแย่งใบเดียวกันระหว่างสองรอบ |
| GET | [/api/v1/trips](<../src/app/api/v1/trips/route.ts>) L9 | trip.read | ตรวจการผูกใบส่งร่างจากคลังเดียวกัน |
| POST | [/api/v1/trips](<../src/app/api/v1/trips/route.ts>) L76 | trip.write | ตรวจการผูกใบส่งร่างจากคลังเดียวกัน |
| PUT | [/api/v1/units/[id]](<../src/app/api/v1/units/[id]/route.ts>) L10 | master.write | ตรวจชื่อและวงจรข้อมูลหน่วย |
| DELETE | [/api/v1/units/[id]](<../src/app/api/v1/units/[id]/route.ts>) L11 | master.delete | ตรวจชื่อและวงจรข้อมูลหน่วย |
| GET | [/api/v1/units](<../src/app/api/v1/units/route.ts>) L12 | master.read | ตรวจชื่อและวงจรข้อมูลหน่วย |
| POST | [/api/v1/units](<../src/app/api/v1/units/route.ts>) L13 | master.write | ตรวจชื่อและวงจรข้อมูลหน่วย |
| POST | [/api/v1/users/[id]/restore](<../src/app/api/v1/users/[id]/restore/route.ts>) L5 | user.delete | ตรวจสถานะบัญชีและผู้จัดการซ้ำก่อนกู้คืน |
| PATCH | [/api/v1/users/[id]](<../src/app/api/v1/users/[id]/route.ts>) L35 | user.write | แยกการล้างสาขาจากไม่ส่งค่า ตรวจการพักบัญชี |
| DELETE | [/api/v1/users/[id]](<../src/app/api/v1/users/[id]/route.ts>) L147 | user.delete | แยกการล้างสาขาจากไม่ส่งค่า ตรวจการพักบัญชี |
| GET | [/api/v1/users](<../src/app/api/v1/users/route.ts>) L29 | user.read | ตรวจสถานะ บทบาท และบัญชีจำลอง |
| POST | [/api/v1/users](<../src/app/api/v1/users/route.ts>) L69 | user.write | ตรวจสถานะ บทบาท และบัญชีจำลอง |
| GET | [/api/v1/waste](<../src/app/api/v1/waste/route.ts>) L9 | waste.read | ตรวจเหตุผล จำนวน และต้นทุนจากล็อต |
| POST | [/api/v1/waste](<../src/app/api/v1/waste/route.ts>) L52 | waste.write | ตรวจเหตุผล จำนวน และต้นทุนจากล็อต |
| GET | [/api/v1/work](<../src/app/api/v1/work/route.ts>) L7 | session | คิวอนุมัติ การรับ และประวัติแยกตามบทบาท |

## UI

Q/M คือจำนวนจุดเรียก useQuery และ useMutation โดยตรง ชื่อ API แสดงเฉพาะส่วนที่ระบุได้จากการเรียก api หรือ fetch ในไฟล์ ไม่รวมการส่งผ่าน props หรือ helper คอลัมน์สุดท้ายเป็นขอบเขตการอ่านโค้ด ผลการทดสอบในเบราว์เซอร์ระบุแยกใน [สรุปการตรวจ](code-review.md) ไม่ได้ถือว่าทุก component มีการทดสอบแยก

| ไฟล์ใน src | Component และบรรทัด | Q/M | API ที่เรียกโดยตรง | จุดตรวจ |
| --- | --- | --- | --- | --- |
| [app/(auth)/login/LoginForm.tsx](<../src/app/(auth)/login/LoginForm.tsx>) | LoginForm L121 | 0/0 | — | ตรวจค่าเริ่มต้นนอกโหมดสาธิตและการปิดปุ่มระหว่างส่ง |
| [app/(auth)/login/page.tsx](<../src/app/(auth)/login/page.tsx>) | LoginPage L4 | 0/0 | — | ตรวจการตั้งค่า demo ฝั่งเซิร์ฟเวอร์ |
| [app/(dashboard)/approvals/page.tsx](<../src/app/(dashboard)/approvals/page.tsx>) | ApprovalsPage L6 | 0/0 | — | ตรวจการเปลี่ยนสาขากับ key ของ WorkQueue |
| [app/(dashboard)/audit/page.tsx](<../src/app/(dashboard)/audit/page.tsx>) | AuditPage L38 | 1/0 | /audit-logs | แยกโหลดล้มเหลวจากไม่พบรายการและผลค้นหาว่าง |
| [app/(dashboard)/dispatch/page.tsx](<../src/app/(dashboard)/dispatch/page.tsx>) | DispatchPage L70 | 5/3 | /dispatch, /outlets/hubs, /outlets/dispatchable, /products, /stock/lots, /dispatch/ | ตรวจรายการรับจริงกับใบส่งทุกบรรทัด รวมยอดศูนย์และการรับซ้ำ |
| [app/(dashboard)/executive/finance/page.tsx](<../src/app/(dashboard)/executive/finance/page.tsx>) | Tile L47, ExecutiveFinancePage L70 | 3/0 | /reports/executive, /reports/sales-trend, /reports/finance, /reports/export | ผูกคีย์กราฟ ตาราง และการส่งออกกับเขตและช่องทาง ตรวจสถานะแต่ละ query |
| [app/(dashboard)/executive/page.tsx](<../src/app/(dashboard)/executive/page.tsx>) | Tile L56, ExecutiveNetworkPage L79 | 1/0 | /reports/executive, /reports/export | ส่งเขต ช่องทาง และช่วงเวลาเดียวกับตัวกรองไป Excel |
| [app/(dashboard)/executive/products/page.tsx](<../src/app/(dashboard)/executive/products/page.tsx>) | Tile L44, ExecutiveProductsPage L67 | 2/0 | /reports/products-performance, /reports/purchase-by-supplier | แยกยอดจัดซื้อสะสมทุกช่วงเวลาออกจากตัวกรองยอดขาย แสดงข้อผิดพลาดผู้ขาย |
| [app/(dashboard)/executive/stores/page.tsx](<../src/app/(dashboard)/executive/stores/page.tsx>) | Tile L53, ExecutiveStoresPage L76 | 1/0 | /reports/executive | ตรวจตัวกรองสาขาเมื่อเปลี่ยนเขต รวมถึง tooltip ที่จอเล็ก |
| [app/(dashboard)/executive/warehouse/page.tsx](<../src/app/(dashboard)/executive/warehouse/page.tsx>) | Tile L56, ExecutiveWarehousePage L79 | 1/0 | /reports/warehouse | ตรวจตัวเลือก DC ยอดค้าง และการแยกช่วงรายงานจากยอดคงเหลือปัจจุบัน |
| [app/(dashboard)/executive/waste/page.tsx](<../src/app/(dashboard)/executive/waste/page.tsx>) | Tile L49, ExecutiveWastePage L72 | 2/0 | /reports/executive, /reports/expiring | เพิ่มเขตในคำขอล็อตใกล้หมดอายุและคีย์แคช |
| [app/(dashboard)/expenses/page.tsx](<../src/app/(dashboard)/expenses/page.tsx>) | ExpensesPage L54 | 2/1 | /expenses, /outlets/mine, /reports/export | ส่งเขตและวันจากฟอร์มตามเวลาไทย ล้างแคชการเงินเมื่อบันทึก |
| [app/(dashboard)/layout.tsx](<../src/app/(dashboard)/layout.tsx>) | DashboardLayout L5 | 0/0 | — | ตรวจ session ก่อนสร้าง AppShell และส่งเฉพาะข้อมูลผู้ใช้ที่จำเป็น |
| [app/(dashboard)/master/page.tsx](<../src/app/(dashboard)/master/page.tsx>) | MasterPage L15 | 4/0 | /units, /categories, /franchisees, /outlets/hubs | ตรวจแท็บตามสิทธิ์ แยกสิทธิ์เห็นราคาซื้อกับสิทธิ์กรอกราคา |
| [app/(dashboard)/notifications/page.tsx](<../src/app/(dashboard)/notifications/page.tsx>) | NotificationsPage L416 | 1/2 | /notifications, /notifications/read-all, /notifications/ | ตรวจการจัดหมวด การนับยังไม่อ่าน การกรองปลายทางและโหลดซ้ำ |
| [app/(dashboard)/page.tsx](<../src/app/(dashboard)/page.tsx>) | Stat L55, BranchTable L83, TaskList L150, RoleDashboard L195, DashboardPage L867 | 13/0 | /reports/sales-trend, /reports/export, /reports/summary, /reports/network, /dispatch, /stock/expiring, /purchase-orders, /notifications/unread-count, /stock-requests, /outlets/mine, /reports/finance, /shifts, /sales, /forecast/purchase | เทียบช่วงเวลาและเขตของ KPI กับไฟล์ส่งออก จับคู่ DC ด้วย id |
| [app/(dashboard)/pos/page.tsx](<../src/app/(dashboard)/pos/page.tsx>) | PosPage L43 | 4/1 | /products, /stock, /promotions/preview, /shifts, /sales, /products/lookup | ตรวจยอดพรีวิว กะปัจจุบัน ตะกร้า พักบิล สแกน และชำระเงินจริงในฐานจำลอง |
| [app/(dashboard)/promotions/page.tsx](<../src/app/(dashboard)/promotions/page.tsx>) | PromotionsPage L94 | 3/3 | /promotions, /categories, /products, /promotions/ | เพิ่มวันเริ่มและสิ้นสุดแบบเวลาไทย ตรวจฟอร์มตามประเภทส่วนลด |
| [app/(dashboard)/receiving/page.tsx](<../src/app/(dashboard)/receiving/page.tsx>) | ReceivingPage L52 | 4/4 | /purchase-orders, /suppliers, /products, /outlets/mine, /purchase-orders/ | ตรวจการเลือก DC รายการ PO อนุมัติ และการรับเป็นล็อต |
| [app/(dashboard)/replenishment/page.tsx](<../src/app/(dashboard)/replenishment/page.tsx>) | ReplenishmentPage L45 | 4/3 | /outlets/mine, /replenishment/suggest, /replenishment/rules, /products, /replenishment/generate, /replenishment/rules/ | ตรวจคีย์ตามสาขา วันประมาณการ ช่วงเติม และการสร้างใบขอซ้ำ |
| [app/(dashboard)/roles/page.tsx](<../src/app/(dashboard)/roles/page.tsx>) | RolesPage L83 | 2/2 | /roles, /permissions, /roles/ | ตรวจบทบาทระบบ การจัดกลุ่มสิทธิ์ และการโหลดคำอธิบายสิทธิ์ |
| [app/(dashboard)/sales/page.tsx](<../src/app/(dashboard)/sales/page.tsx>) | SalesHistoryPage L53 | 2/0 | /outlets/mine, /sales | ตรวจตัวกรองบิลและสถานะยกเลิก แยกมุมมองคลังจากร้าน |
| [app/(dashboard)/settings/page.tsx](<../src/app/(dashboard)/settings/page.tsx>) | StatusBadge L97, SettingsPage L111, Field L679, FormCol L705, UserRow L720 | 4/3 | /users, /roles, /outlets, /users/ | ตรวจรายชื่อใช้งานและพักงาน ตัวกรอง ผู้จัดการร้าน และการคืนบัญชี |
| [app/(dashboard)/shifts/page.tsx](<../src/app/(dashboard)/shifts/page.tsx>) | ShiftsPage L42 | 2/0 | /outlets/mine, /shifts | ตรวจประวัติและเงินต่างกะตามสาขา ปิดการดึงประวัติในมุมมอง DC |
| [app/(dashboard)/stock-requests/page.tsx](<../src/app/(dashboard)/stock-requests/page.tsx>) | StockRequestsPage L64 | 4/2 | /outlets/dispatchable, /stock-requests, /products, /stock, /stock-requests/ | ตรวจปลายทาง สินค้าซ้ำ การแปลงใบขอและปฏิเสธใบขอ |
| [app/(dashboard)/stock/page.tsx](<../src/app/(dashboard)/stock/page.tsx>) | StockPage L51 | 4/1 | /stock, /stock/lots, /stock/movements, /stock/adjust | ตรวจยอดรวมเทียบล็อต การปรับจำนวน เหตุผล และประวัติการเคลื่อนไหว |
| [app/(dashboard)/trips/page.tsx](<../src/app/(dashboard)/trips/page.tsx>) | TripsPage L44 | 3/4 | /trips, /dispatch, /outlets/mine, /trips/ | ตรวจสถานะก่อนออก ยกเลิก และจบรอบ รวมการล้างแคชใบส่ง |
| [app/(dashboard)/waste/page.tsx](<../src/app/(dashboard)/waste/page.tsx>) | WastePage L51 | 4/1 | /waste, /products, /outlets/mine, /stock/lots | ตรวจโหมดดูอย่างเดียว เลือกล็อต เหตุผล และการโหลดสต๊อกหลังบันทึก |
| [app/(dashboard)/wholesale/page.tsx](<../src/app/(dashboard)/wholesale/page.tsx>) | WholesalePage L62 | 3/1 | /customers, /products, /sales | ตรวจมุมมองอ่านอย่างเดียว ราคาและรายการลูกค้าขายส่ง |
| [app/api-docs/page.tsx](<../src/app/api-docs/page.tsx>) | ApiDocsPage L6 | 0/0 | — | ตรวจการโหลด Swagger แบบ async และการล้าง DOM เมื่อเปลี่ยนหน้า |
| [app/layout.tsx](<../src/app/layout.tsx>) | RootLayout L18 | 0/0 | — | ตรวจภาษาไทย ฟอนต์ และขอบเขต Providers |
| [app/providers.tsx](<../src/app/providers.tsx>) | Providers L15 | 0/0 | — | ตรวจ SessionProvider, อายุแคช, การลองซ้ำ และ ConfirmProvider |
| [components/AccountantDashboardPanels.tsx](<../src/components/AccountantDashboardPanels.tsx>) | RegionSummaryTable L24, AccountantShiftVoidPanels L129 | 0/0 | — | แยกสาขาชื่อซ้ำตาม id และใช้ประเภทสาขาจากรายงานเมื่อปิดแล้ว |
| [components/AdminConsole.tsx](<../src/components/AdminConsole.tsx>) | Stat L33, AdminConsole L71 | 1/0 | /admin/console | ตรวจการดึงข้อมูลผิดพลาด ลองใหม่ และการแยกหน้าคอนโซล |
| [components/AppShell.tsx](<../src/components/AppShell.tsx>) | AppShell L40 | 2/0 | /notifications/unread-count, /outlets/mine | ตรวจการเลือกสาขา เมนูตามสิทธิ์ ลิ้นชัก คีย์ลัด และสถานะย่อเมนู |
| [components/CashPanel.tsx](<../src/components/CashPanel.tsx>) | CashPanel L37 | 0/1 | /shifts | ตรวจเปิดกะ รายการเข้าออก ปิดกะและยืนยันยอด |
| [components/CrudTable.tsx](<../src/components/CrudTable.tsx>) | CrudTable L52 | 1/2 | — | ตรวจ pagination ฝั่งเซิร์ฟเวอร์ การคืนค่าฟอร์มเมื่อแก้ไข และเลขว่าง |
| [components/FinanceTable.tsx](<../src/components/FinanceTable.tsx>) | FinanceTable L17 | 1/0 | /reports/finance | แยกคลังด้วยชนิดจากรายงาน แสดงสถานะปิดโดยไม่อาศัยชื่อ |
| [components/ImportPanel.tsx](<../src/components/ImportPanel.tsx>) | ImportPanel L22 | 1/0 | /import/jobs, /import/, /import/template/ | ตรวจดาวน์โหลดแม่แบบ แสดงคำเตือนเมื่อนำเข้าบางแถวไม่สำเร็จ |
| [components/PageHeader.tsx](<../src/components/PageHeader.tsx>) | PageHeader L6 | 0/0 | — | ตรวจชื่อหน้าตาม path บทบาท และชนิดมุมมอง |
| [components/Pager.tsx](<../src/components/Pager.tsx>) | Pager L26 | 0/0 | — | ตรวจขอบเขตเลขหน้า การรีเซ็ตเมื่อกรอง และปุ่มก่อนหน้าถัดไป |
| [components/QueryStatus.tsx](<../src/components/QueryStatus.tsx>) | ดูไฟล์ | 0/0 | — | แยกสถานะ offline, การดึงซ้ำ และ query ที่ปิดไว้ |
| [components/ReceiptHistory.tsx](<../src/components/ReceiptHistory.tsx>) | ReceiptHistory L45 | 1/1 | /sales, /sales/ | ตรวจประวัติตามสาขา เงื่อนไข VOID และรูปแบบพิมพ์ใบเสร็จ |
| [components/Search.tsx](<../src/components/Search.tsx>) | SearchInput L37 | 0/0 | — | ตรวจค้นหาเมื่อข้อมูลว่าง การล้างคำค้น และการค้นหาข้อมูลซ้อน |
| [components/SupplierPrices.tsx](<../src/components/SupplierPrices.tsx>) | SupplierPrices L30 | 3/1 | /suppliers, /products, /suppliers/ | ป้องกันการเรียกดูราคาต้นทุนโดยไม่มี cost.read และรีเซ็ตค่าตามผู้ขาย |
| [components/WorkQueue.tsx](<../src/components/WorkQueue.tsx>) | WorkQueue L33 | 1/1 | /work, /purchase-orders/, /stock-requests/, /shifts | ตรวจกลุ่มงาน สาขา การยืนยัน และสถานะหลังอนุมัติ |
| [components/confirm.tsx](<../src/components/confirm.tsx>) | ConfirmProvider L26 | 0/0 | — | ตรวจการยกเลิกเมื่อปิด dialog และการจัดการคำขอซ้อน |
| [components/mode-toggle.tsx](<../src/components/mode-toggle.tsx>) | ModeToggle L13 | 0/0 | — | ตรวจการเลือกธีมระบบ สว่าง และมืด |
| [components/theme-provider.tsx](<../src/components/theme-provider.tsx>) | ThemeProvider L5 | 0/0 | — | ตรวจการส่ง props ให้ next-themes |
| [components/ui/avatar.tsx](<../src/components/ui/avatar.tsx>) | Avatar L6, AvatarImage L21, AvatarFallback L33 | 0/0 | — | ตรวจ ref รูปและ fallback เมื่อไม่มีรูป |
| [components/ui/badge.tsx](<../src/components/ui/badge.tsx>) | Badge L28 | 0/0 | — | ตรวจการรวม variant และ className ที่ส่งเข้ามา |
| [components/ui/button.tsx](<../src/components/ui/button.tsx>) | Button L39 | 0/0 | — | ตรวจ Slot, ref, disabled และ focus สำหรับคีย์บอร์ด |
| [components/ui/card.tsx](<../src/components/ui/card.tsx>) | Card L4, CardHeader L19, CardTitle L31, CardDescription L43, CardContent L55, CardFooter L63 | 0/0 | — | ตรวจ min-width และการรวมระยะขอบของส่วนย่อย |
| [components/ui/dialog.tsx](<../src/components/ui/dialog.tsx>) | Dialog L7, DialogTrigger L8, DialogPortal L9, DialogClose L10, DialogOverlay L12, DialogContent L27, DialogHeader L51, DialogFooter L60, DialogTitle L72, DialogDescription L86 | 0/0 | — | ตรวจ portal, focus, ปิดด้วย Escape และความสูงบนมือถือ |
| [components/ui/dropdown-menu.tsx](<../src/components/ui/dropdown-menu.tsx>) | DropdownMenu L6, DropdownMenuTrigger L7, DropdownMenuGroup L8, DropdownMenuContent L10, DropdownMenuItem L28, DropdownMenuLabel L46, DropdownMenuSeparator L64 | 0/0 | — | ตรวจความกว้างและการเลื่อนรายการในพื้นที่จำกัด |
| [components/ui/input.tsx](<../src/components/ui/input.tsx>) | Input L4 | 0/0 | — | ตรวจการส่ง type, ref, disabled และ className |
| [components/ui/label.tsx](<../src/components/ui/label.tsx>) | Label L11 | 0/0 | — | ตรวจการส่ง htmlFor และสถานะ disabled ของช่องที่จับคู่ |
| [components/ui/select.tsx](<../src/components/ui/select.tsx>) | Select L7, SelectGroup L8, SelectValue L9, SelectTrigger L11, SelectContent L31, SelectLabel L67, SelectItem L79 | 0/0 | — | ตรวจ trigger, viewport, การตัดข้อความ และเครื่องหมายรายการที่เลือก |
| [components/ui/separator.tsx](<../src/components/ui/separator.tsx>) | Separator L6 | 0/0 | — | ตรวจ orientation และ decorative |
| [components/ui/sonner.tsx](<../src/components/ui/sonner.tsx>) | Toaster L6 | 0/0 | — | ตรวจการส่งธีมและตำแหน่งข้อความแจ้งเตือน |
| [components/ui/switch.tsx](<../src/components/ui/switch.tsx>) | Switch L6 | 0/0 | — | ตรวจสถานะ checked, focus, disabled และการเลื่อน thumb |
| [components/ui/table.tsx](<../src/components/ui/table.tsx>) | Table L4, TableHeader L18, TableBody L26, TableRow L38, TableHead L53, TableCell L68 | 0/0 | — | ตรวจการเลื่อนภายในตาราง หัวตาราง และการส่ง ref |
| [components/ui/tabs.tsx](<../src/components/ui/tabs.tsx>) | Tabs L6, TabsList L7, TabsTrigger L21, TabsContent L35 | 0/0 | — | ตรวจการขึ้นบรรทัดของแถบแท็บ สถานะ active และการเปลี่ยนเนื้อหา |
