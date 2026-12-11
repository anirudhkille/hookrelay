import type { Metadata } from "next";
import { RequestsScreen } from "@/features/requests";

export const metadata: Metadata = {
  title: "Requests",
  description: "Inspect captured webhook requests.",
  alternates: {
    canonical: "/requests/",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function RequestsPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
      <RequestsScreen />
    </main>
  );
}
