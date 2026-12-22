import { handler, ok, requirePerm } from "@/lib/api";
import { productionForecast } from "@/lib/forecast";

export const GET = handler(async (req: Request) => {
  await requirePerm("forecast.read");
  const url = new URL(req.url);
  const hubId = url.searchParams.get("hubId") || undefined;
  const days = Number(url.searchParams.get("days") ?? 7);
  return ok(await productionForecast(hubId, days));
});
