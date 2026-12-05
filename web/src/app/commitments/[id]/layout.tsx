import type { Metadata } from "next";
import type { ReactNode } from "react";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: `Commitment #${id.slice(0, 12)}` };
}

export default function CommitmentLayout({ children }: { children: ReactNode }) {
  return children;
}
