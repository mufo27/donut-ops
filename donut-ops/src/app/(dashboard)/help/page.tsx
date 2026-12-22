"use client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Factory,
  Truck,
  ShoppingCart,
  Boxes,
  BarChart3,
  FileText,
  Gauge,
  Globe,
  Lock,
  ClipboardList,
} from "lucide-react";

const FLOW = [
  {
    icon: Boxes,
    t: "ข้อมูลหลัก",
    d: "ตั้งแฟรนไชส์ซี สาขา วัตถุดิบ สินค้า สูตร (BOM) หรือ Import จาก Excel",
  },
  {
    icon: Factory,
    t: "ผลิตที่ hub",
    d: "ศูนย์ผลิตทำ batch หักวัตถุดิบตามสูตร ได้สินค้าพร้อมส่ง + คำนวณ COGS",
  },
  {
    icon: ClipboardList,
    t: "สั่งของ (SR)",
    d: "สาขาสร้างใบสั่งของเข้าร้านตัวเอง → ศูนย์ผลิตตรวจ/ปรับจำนวนแล้วอนุมัติเป็นใบส่งของ หรือปฏิเสธ",
  },
  {
    icon: Truck,
    t: "ส่งของ (DO)",
    d: "ส่งของ (สต๊อก hub ออก) → สาขาตรวจรับ (สต๊อกเข้า + จับของเสียขนส่ง)",
  },
  {
    icon: ShoppingCart,
    t: "ขายปลีก / ส่ง",
    d: "POS ใช้ราคาปลีก + โปร (ซื้อ 10 แถม 1) · ขายส่งใช้ราคาส่ง + ลูกค้า",
  },
  {
    icon: BarChart3,
    t: "แดชบอร์ดตามบทบาท",
    d: "ทุกบทบาทมีแดชบอร์ดสรุปงานของตัวเอง (ร้าน/โซน/ศูนย์ผลิต/การเงิน) + ส่งออก Excel ได้จากแดชบอร์ด",
  },
  {
    icon: Gauge,
    t: "ภาพรวมผู้บริหาร",
    d: "Executive Cockpit: P&L, จัดอันดับสาขา, margin, ข้อแนะนำอัตโนมัติ",
  },
];

const SCOPE = [
  [
    "HQ_ADMIN",
    "ดูแลระบบทั้งหมด — จัดการผู้ใช้และสิทธิ์, ข้อมูลหลัก, นำเข้า/สำรอง, ตรวจสอบกิจกรรม",
  ],
  ["EXECUTIVE", "ดูภาพรวมและรายงานทั้งเครือข่ายเพื่อตัดสินใจ (อ่านอย่างเดียว)"],
  [
    "NETWORK_MANAGER",
    "บริหารสาขาในโซน — อนุมัติใบสั่งซื้อ, สั่งส่งของไปสาขาที่ดูแล และติดตามยอดขาย/สต๊อก/ของเสีย (ไม่แก้ไขข้อมูลหลัก)",
  ],
  ["HUB_PRODUCTION", "ผลิตตามใบสั่ง, บันทึกวัตถุดิบ/สินค้า/สูตร, จัดซื้อวัตถุดิบ, อนุมัติใบสั่งของจากสาขา, ดูแลสต๊อก และส่งของให้สาขา"],
  [
    "STORE_MANAGER",
    "ดูแลร้านที่ตนประจำ — สั่งของจากศูนย์ผลิต, ตรวจรับ, ขายปลีก/ส่ง, คุมสต๊อก/ของเสีย",
  ],
  ["CASHIER", "ขายหน้าร้านผ่าน POS, ตรวจรับสินค้า และบันทึกของเสียหน้าร้าน"],
  ["ACCOUNTANT", "บันทึกรายจ่าย, ตรวจต้นทุน–กำไร, และออกรายงานบัญชี"],
];

export default function HelpPage() {
  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          คู่มือใช้งาน DonutOps
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          ระบบบริหารเครือข่ายสาขาและศูนย์ผลิต — ผลิตกลาง · กระจาย · ขายปลีก/ส่ง
        </p>
      </div>

      <Card>
        <CardContent className="p-6">
          <h2 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <FileText className="h-4 w-4" /> กระบวนการหลัก (Business Flow)
          </h2>
          <div className="space-y-4">
            {FLOW.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
                      <Icon className="h-5 w-5" />
                    </span>
                    {i < FLOW.length - 1 && (
                      <span className="mt-1 w-px flex-1 bg-border" />
                    )}
                  </div>
                  <div className="pb-1">
                    <div className="font-medium text-sm">
                      {i + 1}. {f.t}
                    </div>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {f.d}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Globe className="h-4 w-4" /> การเลือกสาขา &amp; ขอบเขตข้อมูล
          </h2>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <Globe className="h-4 w-4 flex-none mt-0.5 text-foreground" />
              <span>
                เลือก <b className="text-foreground">“ทุกสาขา (เครือข่าย)”</b>{" "}
                ที่มุมซ้ายบนเพื่อดูภาพรวมทั้งระบบ (ใช้ได้กับผู้ดูแล/ผู้บริหาร/บัญชี)
                แล้วเลือกสาขาใดสาขาหนึ่งเพื่อเจาะข้อมูล
              </span>
            </li>
            <li className="flex gap-2">
              <Boxes className="h-4 w-4 flex-none mt-0.5 text-foreground" />
              <span>
                ข้อมูลทุกหน้ากรองตามสิทธิ์อัตโนมัติ — เห็นเฉพาะสาขาใน scope ของตัวเอง และ
                <b className="text-foreground">
                  เปลี่ยนทุกกราฟ/ตารางทันทีเมื่อสลับสาขา
                </b>
              </span>
            </li>
            <li className="flex gap-2">
              <Lock className="h-4 w-4 flex-none mt-0.5 text-foreground" />
              <span>
                แคชเชียร์และศูนย์ผลิต<b className="text-foreground">ล็อกสาขาเดียว</b>{" "}
                (ไม่มีตัวเลือก “ทุกสาขา”); การขอข้ามสาขาถูกปฏิเสธที่ฝั่งเซิร์ฟเวอร์ (403)
              </span>
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Gauge className="h-4 w-4" /> ภาพรวมผู้บริหาร (Executive Cockpit)
          </h2>
          <p className="text-sm text-muted-foreground mb-3">
            เมนู “ภาพรวมผู้บริหาร” — หน้าสรุปสำหรับตัดสินใจ (อ่านอย่างเดียว)
            เปิดมาเห็นภาพรวมทั้งเครือข่ายก่อน แล้วเลือกเจาะรายสาขาได้
          </p>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span>• งบกำไรย่อ (P&amp;L)</span>
            <span>• จัดอันดับสาขา + %โตเทียบช่วง</span>
            <span>• Margin รายเมนู (สูงสุด/ต่ำ)</span>
            <span>• สัดส่วนช่องทาง &amp; หมวดสินค้า</span>
            <span>• ข้อสังเกต &amp; แนะนำอัตโนมัติ</span>
            <span>• Alerts (ใกล้หมด/ขาดสต๊อก/รออนุมัติ)</span>
            <span>• เลือกช่วง 7/30/90 วัน</span>
            <span>• Export Excel</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <h2 className="text-sm font-semibold mb-3">หน้าที่ของแต่ละบทบาท</h2>
          <div className="space-y-2 text-sm">
            {SCOPE.map(([r, d]) => (
              <div key={r}>
                <Badge variant="secondary">{r.replace("_", " ")}</Badge>{" "}
                <span className="text-muted-foreground ml-2">{d}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <h2 className="text-sm font-semibold mb-2">บัญชีทดลอง</h2>
          <p className="text-sm text-muted-foreground">
            รหัสผ่านทุกบัญชี{" "}
            <span className="font-mono text-foreground">123456</span>
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            ทั้งเครือข่าย: admin@ · exec@ · account@ · produce@ (ศูนย์ผลิต)
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            ผู้จัดการโซน: manager@ (อุดรธานี) · manager2@ (ขอนแก่น)
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            รายร้าน: sm-ud-01@ / sm-ud-02@ / sm-kk-01@ / sm-kk-02@ (ผู้จัดการร้าน) ·
            cashier@ / cashier-ud-02@ / cashier-kk-01@ / cashier-kk-02@ (แคชเชียร์){" "}
            <span className="opacity-70">donutops.test</span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
