import LoginForm from "./LoginForm";
import { demoEnabled } from "@/lib/runtime";
export const dynamic = "force-dynamic";
export default function LoginPage() {
  return <LoginForm demo={demoEnabled()} />;
}
