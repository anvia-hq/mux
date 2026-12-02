import type { HTMLAttributes } from "react";

export type BadgeVariant = "default" | "success" | "warning" | "destructive" | "muted";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: "bg-primary/10 text-primary border-primary/20",
  success: "bg-success/10 text-success border-success/20",
  warning: "bg-warning/10 text-warning border-warning/20",
  destructive: "bg-destructive/10 text-destructive border-destructive/20",
  muted: "bg-muted text-muted-foreground border-border",
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  default: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground",
};

export function Badge({
  variant = "muted",
  dot = false,
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      {...props}
      className={`inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-1.5 font-mono text-xs font-medium leading-none ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {dot ? <span className={`size-1.5 rounded-full ${DOT_CLASSES[variant]}`} /> : null}
      {children}
    </span>
  );
}
