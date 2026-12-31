import type { Metadata } from "next";
import { Automation } from "@/components/Automation";

export const metadata: Metadata = { title: "Automation" };

export default function Page() {
  return <Automation />;
}
