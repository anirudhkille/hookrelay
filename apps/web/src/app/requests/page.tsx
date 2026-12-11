import type { Metadata } from "next";
import { RequestsScreen } from "@/features/requests";

export const metadata: Metadata = {
  title: "Requests",
  description: "Inspect captured webhook requests.",
};

export default function RequestsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <RequestsScreen />
    </main>
  );
}
