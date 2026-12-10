import type { InputHTMLAttributes } from "react";

export const inputClassName =
  "h-10 w-full rounded-control border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, ...props }: InputProps) {
  return <input className={[inputClassName, className].filter(Boolean).join(" ")} {...props} />;
}
