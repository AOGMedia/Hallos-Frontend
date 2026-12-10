import type { Metadata } from "next";
import { NO_INDEX, sectionTitle } from "@/lib/metadata";

// Quiz classes: the list and each quiz's page are public (visitors can look,
// signing in is asked for at Register). The studio under /studio has its own
// sign-in guard. Kept out of search until quiz classes launch.
export const metadata: Metadata = {
  title: sectionTitle("Quiz classes"),
  robots: NO_INDEX,
};

export default function QuizClassesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
