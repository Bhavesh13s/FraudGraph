import Landing from "@/components/Landing";
import { landingData } from "@/lib/landing";

export const dynamic = "force-dynamic";

export default function Page() {
  return <Landing {...landingData()} />;
}
