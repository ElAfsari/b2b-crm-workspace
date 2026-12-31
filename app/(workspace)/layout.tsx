import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import { getUser } from "@/lib/server/auth";

// Sends visitors to the sign-in page. The data itself is protected in the API,
// which checks the session on every request.
export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const user = await getUser(await headers());
  if (!user) redirect("/login");
  return <Shell userName={user.name} demo={user.isAnonymous ?? false}>{children}</Shell>;
}
