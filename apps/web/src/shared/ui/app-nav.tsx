type AppNavSection = "endpoints" | "requests";

interface AppNavProps {
  current: AppNavSection;
}

const links: Array<{ href: string; label: string; section: AppNavSection }> = [
  { href: "/endpoints/", label: "Endpoints", section: "endpoints" },
  { href: "/requests/", label: "Requests", section: "requests" },
];

const focusClasses =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";

function navLinkClasses(active: boolean): string {
  return [
    "rounded-control px-3 py-1.5 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none",
    active
      ? "bg-surface-hover text-foreground"
      : "text-muted hover:bg-surface hover:text-foreground",
    focusClasses,
  ].join(" ");
}

export function AppNav({ current }: AppNavProps) {
  return (
    <nav
      aria-label="Main"
      className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4"
    >
      <a
        href="/"
        className={`inline-flex items-center gap-2 rounded-control font-mono text-xs font-medium text-foreground ${focusClasses}`}
      >
        <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
        HookRelay
      </a>

      <div className="flex items-center gap-1">
        {links.map((link) => (
          <a
            key={link.section}
            href={link.href}
            aria-current={current === link.section ? "page" : undefined}
            className={navLinkClasses(current === link.section)}
          >
            {link.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
