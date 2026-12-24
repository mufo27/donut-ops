"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Cookie, Mail, Lock, ArrowRight } from "lucide-react";
import { ModeToggle } from "@/components/mode-toggle";
import { setViewScope } from "@/lib/outletStore";

// ปุ่มบัญชีทดลอง = "บทบาท · ร้าน/เขต" ทุกปุ่ม (name ใช้แสดงใน tooltip)
const GROUPS = [
  {
    label: "ทั้งเครือข่าย",
    items: [
      {
        role: "ผู้ดูแลระบบ",
        place: "ทั้งเครือข่าย",
        name: "ณัฐพล ศรีอุดม",
        email: "admin@donutops.test",
      },
      {
        role: "ผู้บริหาร",
        place: "ทั้งเครือข่าย",
        name: "อานนท์ กิตติวรกุล",
        email: "exec@donutops.test",
      },
      {
        role: "ฝ่ายบัญชี",
        place: "ทั้งเครือข่าย",
        name: "สุนิสา แสงจันทร์",
        email: "account@donutops.test",
      },
      {
        role: "เจ้าหน้าที่ DC",
        place: "ศูนย์กระจายอุดรธานี",
        name: "สมโภชน์ ขันติโย",
        email: "produce@donutops.test",
      },
    ],
  },
  {
    label: "ผู้จัดการเขต",
    items: [
      {
        role: "ผู้จัดการเขต",
        place: "โซนอุดรธานี",
        name: "ปิยะพงษ์ พงษ์ไพบูลย์",
        email: "manager@donutops.test",
      },
      {
        role: "ผู้จัดการเขต",
        place: "โซนขอนแก่น",
        name: "จันทร์เพ็ญ อินทร์อ่อน",
        email: "manager2@donutops.test",
      },
    ],
  },
  {
    label: "สาขาอุดรธานี",
    items: [
      {
        role: "ผู้จัดการร้าน",
        place: "เซ็นทรัลอุดร",
        name: "วิไล จันทะคัด",
        email: "sm-ud-01@donutops.test",
      },
      {
        role: "พนักงาน",
        place: "เซ็นทรัลอุดร",
        name: "อรุณี ผิวใส",
        email: "cashier@donutops.test",
      },
      {
        role: "ผู้จัดการร้าน",
        place: "ตลาดบ้านห้วย",
        name: "ประสิทธิ์ บุญเรือง",
        email: "sm-ud-02@donutops.test",
      },
      {
        role: "พนักงาน",
        place: "ตลาดบ้านห้วย",
        name: "กมลชนก ลีลา",
        email: "cashier-ud-02@donutops.test",
      },
    ],
  },
  {
    label: "สาขาขอนแก่น",
    items: [
      {
        role: "ผู้จัดการร้าน",
        place: "เซ็นทรัลขอนแก่น",
        name: "กานดา ศรีวิชา",
        email: "sm-kk-01@donutops.test",
      },
      {
        role: "พนักงาน",
        place: "เซ็นทรัลขอนแก่น",
        name: "ศิริพร นาเมือง",
        email: "cashier-kk-01@donutops.test",
      },
      {
        role: "ผู้จัดการร้าน",
        place: "ตลาดต้นตาล",
        name: "ธีรพงษ์ ทองแท้",
        email: "sm-kk-02@donutops.test",
      },
      {
        role: "พนักงาน",
        place: "ตลาดต้นตาล",
        name: "บุญมี ตันเรือง",
        email: "cashier-kk-02@donutops.test",
      },
    ],
  },
];

export default function LoginForm({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState(demo ? "manager@donutops.test" : "");
  const [password, setPassword] = useState(demo ? "123456" : "");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErr("");
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) return setErr("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
    setViewScope({ kind: "all", outletId: null, region: null });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="min-h-dvh grid grid-cols-1 place-items-center p-3 pt-16 sm:px-4 bg-background">
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>
      <Card className="w-full max-w-md shadow-lg">
        <CardContent className="p-4 sm:p-7">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Cookie className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight leading-none">
                BranchFlow
              </h1>
              <p className="text-xs text-muted-foreground mt-1">
                ระบบศูนย์กระจายสินค้าและเครือข่ายสาขา
              </p>
            </div>
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">อีเมล</Label>
              <div className="relative">
                <Mail className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  className="pl-9"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@donutops.test"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">รหัสผ่าน</Label>
              <div className="relative">
                <Lock className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  className="pl-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
            {err && <p className="text-sm text-destructive">{err}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                "กำลังเข้าสู่ระบบ…"
              ) : (
                <>
                  เข้าสู่ระบบ <ArrowRight />
                </>
              )}
            </Button>
          </form>

          {demo && (
            <div className="mt-6">
              <p className="text-xs text-muted-foreground mb-3">
                บัญชีทดลอง (รหัสผ่าน <span className="font-mono">123456</span>)
              </p>
              <div className="space-y-3">
                {GROUPS.map((g) => (
                  <div key={g.label}>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 mb-1.5">
                      {g.label}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.items.map((d) => (
                        <Button
                          key={d.email}
                          type="button"
                          variant="outline"
                          size="sm"
                          title={`${d.name} · ${d.email}`}
                          onClick={() => {
                            setEmail(d.email);
                            setPassword("123456");
                          }}
                        >
                          {d.role}
                          <span className="text-muted-foreground font-normal">
                            {" · "}
                            {d.place}
                          </span>
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
