import type { Metadata } from "next";
import { RecordsPage } from "@/components/RecordsPage";

export const metadata: Metadata = { title: "Tasks" };

export default function Page() {
  return <RecordsPage tab="tasks" />;
}
