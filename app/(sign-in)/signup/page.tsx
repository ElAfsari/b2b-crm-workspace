import type { Metadata } from "next";
import { SignInForm } from "@/components/SignInForm";

export const metadata: Metadata = { title: "Create account" };

export default function Page() {
  return <SignInForm mode="signup" />;
}
