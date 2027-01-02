import type { Metadata } from "next";
import { Assistant } from "@/components/Assistant";

export const metadata: Metadata = { title: "AI Assistant" };

export default async function Page({ searchParams }: { searchParams: Promise<{ skill?: string }> }) {
  const { skill } = await searchParams;
  return <Assistant key={skill} skill={skill} />;
}
