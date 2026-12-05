import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Sandbox" };

export default function SandboxLayout({ children }: { children: ReactNode }) {
  return children;
}
