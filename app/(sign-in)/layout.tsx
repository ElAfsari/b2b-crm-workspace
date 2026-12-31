import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getUser } from "@/lib/server/auth";

export default async function SignInLayout({ children }: { children: ReactNode }) {
  if (await getUser(await headers())) redirect("/");
  return <main className="sign-in">{children}</main>;
}
