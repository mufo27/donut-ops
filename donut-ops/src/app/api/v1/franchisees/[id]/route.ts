import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";
import { franchiseConfig as cfg } from "@/lib/franchise";
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
