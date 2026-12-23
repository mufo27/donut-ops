type Env = Record<string, string | undefined>;
export function demoEnabled(env: Env = process.env) {
  return (
    env.BRANCHFLOW_ENV === "demo" ||
    (!env.BRANCHFLOW_ENV && env.BRANCHFLOW_PORTFOLIO === "1")
  );
}
export function loginEnabled(env: Env = process.env) {
  if (demoEnabled(env)) return true;
  const mode = env.BRANCHFLOW_ENV;
  if (
    mode === "test" ||
    mode === "development" ||
    (!mode && env.NODE_ENV === "development")
  )
    return true;
  return (
    (mode === "staging" || mode === "production") &&
    env.BRANCHFLOW_PORTFOLIO !== "1" &&
    !!env.DATABASE_URL &&
    (env.NEXTAUTH_SECRET?.length ?? 0) >= 32 &&
    !!env.NEXTAUTH_URL?.startsWith("https://")
  );
}
export function canSeed(env: Env) {
  const uri = new URL(env.DATABASE_URL!);
  return (
    ((!env.BRANCHFLOW_ENV || env.BRANCHFLOW_ENV === "test") &&
      uri.hostname === "127.0.0.1" &&
      uri.pathname === "/branchflow_test") ||
    (env.BRANCHFLOW_ENV === "demo" &&
      uri.hostname === "postgres" &&
      uri.pathname === "/donutops" &&
      env.BRANCHFLOW_SEED_DEMO === "1")
  );
}
export function errorEvent(area: "api" | "audit" | "auth", error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  return {
    area,
    id: crypto.randomUUID(),
    code: typeof code === "string" && /^P\d{4}$/.test(code) ? code : "INTERNAL",
  };
}
