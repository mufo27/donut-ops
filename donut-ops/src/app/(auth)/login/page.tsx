import LoginForm from "./LoginForm";
import { demoEnabled } from "@/lib/runtime";
export const dynamic = "force-dynamic";
export default function LoginPage() {
  const showDemo =
    demoEnabled() ||
    process.env.BRANCHFLOW_ENV === "development" ||
    (!process.env.BRANCHFLOW_ENV && process.env.NODE_ENV === "development");
  return <LoginForm demo={showDemo} />;
}
