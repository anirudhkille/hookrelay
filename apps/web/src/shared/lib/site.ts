export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://hookrelay.anirudhkille.workers.dev";

export const SITE_NAME = "HookRelay";

export const SITE_TITLE = "HookRelay — Catch every webhook.";

export const SITE_DESCRIPTION =
  "Capture raw webhooks, inspect every header, relay to your destination with signed retries, and replay anything that failed.";

export const AUTHOR_NAME = "Anirudh Kille";

export const AUTHOR_LINKS = [
  { label: "Website", href: "https://www.anirudhkille.com/" },
  { label: "GitHub", href: "https://github.com/anirudhkille" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/anirudh-kille" },
] as const;
