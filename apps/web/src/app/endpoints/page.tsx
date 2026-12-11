import type { Metadata } from "next";
import { EndpointsScreen } from "@/features/endpoints";

export const metadata: Metadata = {
  title: "Endpoints",
  description: "Create and manage webhook endpoints.",
  alternates: {
    canonical: "/endpoints/",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function EndpointsPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-3xl px-6 py-10 sm:py-14">
      <EndpointsScreen />
    </main>
  );
}
