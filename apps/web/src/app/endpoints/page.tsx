import type { Metadata } from "next";
import { EndpointsScreen } from "@/features/endpoints";

export const metadata: Metadata = {
  title: "Endpoints",
};

export default function EndpointsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12 sm:py-16">
      <EndpointsScreen />
    </main>
  );
}
