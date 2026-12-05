import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Commitments" };

export default function CommitmentsLayout({ children }: { children: ReactNode }) {
  return children;
}
