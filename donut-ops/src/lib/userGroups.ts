// จัดกลุ่มผู้ใช้ตาม "สถานที่" (roster) — ใช้ร่วมกันระหว่าง UI และเทสต์
export const CENTRAL_ROLES = ["HQ_ADMIN", "EXECUTIVE", "ACCOUNTANT"];

// ลำดับสายงาน: ผู้บริหารระบบ/บริษัทขึ้นก่อน, ในร้าน = ผู้จัดการร้านก่อนพนักงาน
// (API เรียงตามชื่อ role เปล่า ๆ จะทำให้พนักงานขึ้นก่อนผู้จัดการ ซึ่งผิดธรรมชาติ)
export const ROLE_RANK = [
  "HQ_ADMIN",
  "EXECUTIVE",
  "NETWORK_MANAGER",
  "DC_STAFF",
  "STORE_MANAGER",
  "CASHIER",
  "ACCOUNTANT",
];
const rank = (r: string) => {
  const i = ROLE_RANK.indexOf(r);
  return i < 0 ? 99 : i;
};
// บทบาทเดียวกัน → คนที่มาก่อน (senior) อยู่ข้างบน, เท่ากันค่อยเรียงชื่อ
const startMs = (u: any) => (u.startDate ? new Date(u.startDate).getTime() : 0);
const byRank = (a: any, b: any) =>
  rank(a.role) - rank(b.role) ||
  startMs(a) - startMs(b) ||
  String(a.name).localeCompare(String(b.name), "th");

export const OUTLET_TYPE_TH: Record<string, string> = {
  KIOSK: "คีออส",
  SHOP: "ร้าน",
  EXTRA: "ร้าน (EXTRA)",
  DISTRIBUTION_CENTER: "ศูนย์กระจายสินค้า",
};

export type UserGroup = {
  id: string;
  title: string;
  tag: string;
  kind: "central" | "hub" | "province";
  people: any[];
  subs?: { id: string; name: string; type: string; people: any[] }[];
};

export function buildGroups(
  list: any[],
  provinceOrder: string[] = [],
): UserGroup[] {
  const groups: UserGroup[] = [];

  const central = list
    .filter((u) => CENTRAL_ROLES.includes(u.role) && !u.outletId)
    .sort(byRank);
  if (central.length)
    groups.push({
      id: "central",
      title: "ส่วนกลาง / ทั้งเครือข่าย",
      tag: "สำนักงานใหญ่",
      kind: "central",
      people: central,
    });

  const hub = list
    .filter((u) => u.outletType === "DISTRIBUTION_CENTER")
    .sort(byRank);
  if (hub.length)
    groups.push({
      id: "hub",
      title: hub[0].outlet ?? "ศูนย์กระจายสินค้า",
      tag: "รับและกระจายสินค้า",
      kind: "hub",
      people: hub,
    });

  const names: string[] = [];
  for (const u of list) {
    if (u.outletType === "DISTRIBUTION_CENTER") continue;
    const pv = u.province ?? (u.role === "NETWORK_MANAGER" ? u.region : null);
    if (pv && !names.includes(pv)) names.push(pv);
  }
  names.sort(
    (a, b) =>
      (provinceOrder.indexOf(a) < 0 ? 99 : provinceOrder.indexOf(a)) -
        (provinceOrder.indexOf(b) < 0 ? 99 : provinceOrder.indexOf(b)) ||
      a.localeCompare(b, "th"),
  );

  for (const pv of names) {
    const managers = list
      .filter((u) => u.role === "NETWORK_MANAGER" && u.region === pv)
      .sort(byRank);
    const inProv = list.filter(
      (u) =>
        u.outletType !== "DISTRIBUTION_CENTER" &&
        u.role !== "NETWORK_MANAGER" &&
        (u.province ?? null) === pv,
    );
    if (!managers.length && !inProv.length) continue;

    const outletIds: string[] = [];
    for (const u of inProv)
      if (u.outletId && !outletIds.includes(u.outletId))
        outletIds.push(u.outletId);
    // เรียงร้านตามรหัสสาขา (UD-01 ก่อน UD-02) ไม่ใช่ตามชื่อคนที่เจอก่อน
    outletIds.sort((a, b) => {
      const ca = inProv.find((u) => u.outletId === a)?.outletCode ?? a;
      const cb = inProv.find((u) => u.outletId === b)?.outletCode ?? b;
      return String(ca).localeCompare(String(cb));
    });
    const subs = outletIds.map((id) => {
      const owner = inProv.find((u) => u.outletId === id);
      return {
        id,
        name: owner?.outlet ?? id,
        type: owner?.outletType ?? "",
        people: inProv.filter((u) => u.outletId === id).sort(byRank),
      };
    });
    groups.push({
      id: `pv-${pv}`,
      title: `จังหวัด${pv}`,
      tag: `${subs.length} สาขา`,
      kind: "province",
      people: managers,
      subs,
    });
  }
  return groups;
}

export function groupSize(g: UserGroup) {
  return (
    g.people.length + (g.subs ?? []).reduce((a, s) => a + s.people.length, 0)
  );
}

// แบ่งหน้าโดยไม่ให้กลุ่มขาดกลาง
export function paginateGroups(groups: UserGroup[], minPer = 10) {
  const pages: UserGroup[][] = [];
  let cur: UserGroup[] = [];
  let n = 0;
  for (const g of groups) {
    const size = groupSize(g);
    if (n > 0 && n + size > minPer) {
      pages.push(cur);
      cur = [];
      n = 0;
    }
    cur.push(g);
    n += size;
  }
  if (cur.length) pages.push(cur);
  return pages;
}
