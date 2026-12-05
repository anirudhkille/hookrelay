import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center gap-4 px-6 py-16">
      <p className="font-mono text-xs tracking-widest text-muted uppercase">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-muted">The page you asked for does not exist.</p>
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href="/">
        Back to HookRelay
      </Link>
    </main>
  );
}
