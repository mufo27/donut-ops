import { handler, ok, requirePerm } from "@/lib/api";
import { purchaseSuggestion } from "@/lib/forecast";

export const GET = handler(async (req: Request) => {
  await requirePerm("forecast.read");
  const url = new URL(req.url);
  const dcId =
    url.searchParams.get("dcId") || url.searchParams.get("hubId") || undefined;
  const days = Number(url.searchParams.get("days") ?? 7);
  return ok(await purchaseSuggestion(dcId, days));
});