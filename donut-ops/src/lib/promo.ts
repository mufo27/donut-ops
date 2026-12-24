import { num } from "@/lib/api";

export type PromoLine = {
  productId: string;
  categoryId: string;
  qty: number;
  unitPrice: number;
};
export type PromoInput = {
  id: string;
  name: string;
  type: string;
  scope: string;
  scopeId: string | null;
  buyQty: number | null;
  getQty: number | null;
  percent: number | { toNumber(): number } | null;
  bundlePrice: number | { toNumber(): number } | null;
  validFrom?: Date | null;
  validTo?: Date | null;
  active?: boolean;
};

function matchScope(p: PromoInput, l: PromoLine) {
  if (p.scope === "ALL") return true;
  if (p.scope === "PRODUCT") return p.scopeId === l.productId;
  if (p.scope === "CATEGORY") return p.scopeId === l.categoryId;
  return false;
}

export function applyPromotions(
  lines: PromoLine[],
  promos: PromoInput[],
  now = new Date(),
) {
  let discount = 0;
  const applied: string[] = [];
  for (const p of promos) {
    if (
      p.active === false ||
      (p.validFrom && now < p.validFrom) ||
      (p.validTo && now >= p.validTo)
    )
      continue;
    const hit = lines.filter((l) => matchScope(p, l));
    if (!hit.length) continue;
    if (p.type === "BUY_X_GET_Y" && p.buyQty && p.getQty) {
      let free = 0;
      for (const l of hit) {
        const f = Math.floor(l.qty / p.buyQty) * p.getQty;
        free += f;
        discount += f * l.unitPrice;
      }
      if (free > 0) applied.push(`${p.name} (ฟรี ${free} ชิ้น)`);
    } else if (p.type === "PERCENT_OFF" && p.percent) {
      const base = hit.reduce((s, l) => s + l.qty * l.unitPrice, 0);
      const d = (base * num(p.percent)) / 100;
      if (d > 0) {
        discount += d;
        applied.push(`${p.name} (-${num(p.percent)}%)`);
      }
    } else if (p.type === "SET_PRICE" && p.bundlePrice) {
      const totalQty = hit.reduce((s, l) => s + l.qty, 0);
      const base = hit.reduce((s, l) => s + l.qty * l.unitPrice, 0);
      if (totalQty > 0 && num(p.bundlePrice) < base) {
        discount += base - num(p.bundlePrice);
        applied.push(p.name);
      }
    }
  }
  return { discount: Math.round(discount * 100) / 100, applied };
}
