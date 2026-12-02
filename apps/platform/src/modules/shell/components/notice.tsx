import { IconAlertTriangle, IconCircleX, IconInfoCircle } from "@tabler/icons-react";
import type { ReactNode } from "react";

type NoticeTone = "error" | "warning" | "info";

const TONE_CLASSES: Record<NoticeTone, string> = {
  error: "border-destructive/25 bg-destructive/[0.06] text-destructive",
  warning: "border-warning/25 bg-warning/[0.06] text-warning",
  info: "border-border bg-muted text-muted-foreground",
};

const TONE_ICONS = {
  error: IconCircleX,
  warning: IconAlertTriangle,
  info: IconInfoCircle,
};

export function Notice({
  tone = "error",
  children,
  action,
}: {
  tone?: NoticeTone;
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon = TONE_ICONS[tone];

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs leading-relaxed ${TONE_CLASSES[tone]}`}
    >
      <Icon size={15} stroke={1.75} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}
