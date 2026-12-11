import Link from "next/link";
import { Kicker } from "@/shared/ui/kicker";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16"
    >
      <Kicker>404</Kicker>
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-muted">The page you asked for does not exist.</p>
      <Link
        className="w-fit rounded-control text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        href="/"
      >
        Back to HookRelay
      </Link>
    </main>
  );
}
