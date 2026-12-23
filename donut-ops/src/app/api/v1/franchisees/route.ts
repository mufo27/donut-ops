import { makeListRoute, makeCreateRoute } from "@/lib/crud";
import { franchiseConfig as cfg } from "@/lib/franchise";
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
