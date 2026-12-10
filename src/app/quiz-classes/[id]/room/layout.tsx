import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { NO_INDEX, sectionTitle } from "@/lib/metadata";

// The live quiz room: signed-in, full screen, kept out of search.
export const metadata: Metadata = {
  title: sectionTitle("Quiz room"),
  robots: NO_INDEX,
};

export default function QuizRoomLayout({ children }: { children: React.ReactNode }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}
