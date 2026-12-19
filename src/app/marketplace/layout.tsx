import type { Metadata } from "next";
import { NO_INDEX, sectionTitle } from "@/lib/metadata";

// The marketplace: browsing, stores and offers are public (signing in is asked
// for at checkout). Kept out of search until it launches.
export const metadata: Metadata = {
  title: sectionTitle("Marketplace"),
  robots: NO_INDEX,
};

export default function MarketplaceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
