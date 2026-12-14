import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { NO_INDEX, sectionTitle } from "@/lib/metadata";

// The quiz class studio: signed-in, full screen, kept out of search.
export const metadata: Metadata = {
  title: sectionTitle("Quiz class studio"),
  robots: NO_INDEX,
};

export default function QuizClassStudioLayout({ children }: { children: React.ReactNode }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}
