import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Bounties" };

export default function BountiesLayout({ children }: { children: ReactNode }) {
  return children;
}
