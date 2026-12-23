type LotBalance = {
  outletId: string;
  productId: string;
  expiryDate: Date;
  qty: unknown;
};
export function lotBalances(lots: LotBalance[], now = Date.now()) {
  const map = new Map<
    string,
    { available: number; expired: number; expiring: number }
  >();
  for (const lot of lots) {
    const key = lot.outletId + ":" + lot.productId;
    const value = map.get(key) ?? { available: 0, expired: 0, expiring: 0 };
    const remaining = lot.expiryDate.getTime() - now;
    if (remaining <= 0) value.expired += Number(lot.qty);
    else {
      value.available += Number(lot.qty);
      if (remaining <= 5 * 86400000) value.expiring += Number(lot.qty);
    }
    map.set(key, value);
  }
  return map;
}

export function refill(
  min: number,
  max: number,
  available: number,
  inbound: number,
  avg: number,
  days: number,
  pack: number,
) {
  // Keep the existing max policy unless the operator selects a forecast horizon.
  const target = days
    ? Math.min(max, Math.max(min, Math.ceil(avg * days) + min))
    : max;
  const gap = Math.max(0, target - available - inbound);
  const size = Math.max(1, pack);
  const rounded = Math.ceil(gap / size) * size;
  return rounded + available + inbound <= max ? rounded : Math.ceil(gap);
}
