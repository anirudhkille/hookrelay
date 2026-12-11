import type { Metadata } from "next";
import { AuthPanel } from "@/features/auth";
import { Kicker } from "@/shared/ui/kicker";
import { RelayTrace } from "@/shared/ui/relay-trace";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  return (
    <main
      id="main-content"
      className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-16"
    >
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center lg:gap-16">
        <div>
          <Kicker>Webhook relay</Kicker>

          <h1 className="mt-4 text-3xl font-semibold tracking-tight">Catch every webhook.</h1>

          <p className="mt-4 max-w-prose text-base text-muted">
            Capture raw requests, inspect every header, relay to your destination with signed
            retries, and replay anything that failed.
          </p>

          <section aria-labelledby="account-heading" className="mt-8 border-t border-border pt-6">
            <h2 id="account-heading" className="text-sm font-medium">
              Account
            </h2>
            <p className="mt-1 text-sm text-muted">
              Create an endpoint or jump back into your captured requests.
            </p>
            <div className="mt-4">
              <AuthPanel />
            </div>
          </section>
        </div>

        <RelayTrace />
      </div>
    </main>
  );
}
