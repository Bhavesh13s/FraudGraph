import App from "@/components/App";
import { demoUsers } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <div className="h-dvh overflow-hidden">
      <App demoUsers={demoUsers()} />
    </div>
  );
}
