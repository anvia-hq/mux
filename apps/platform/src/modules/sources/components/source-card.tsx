import { Button } from "@mux/ui/button";
import { Menu, type MenuItemSpec } from "@mux/ui/menu";
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconCircleDashed,
  IconDots,
  IconLock,
  IconPlus,
  IconTool,
} from "@tabler/icons-react";
import type { ReactNode } from "react";
import { describeSourceTarget } from "../source-meta";
import type { SourceItem } from "../types";
import { SourceMark } from "./source-mark";

const CARD =
  "group relative flex min-h-[92px] items-center gap-3.5 rounded-lg border bg-card px-4 py-3.5 transition-[border-color,transform,box-shadow] duration-200 ease-out";

const INTERACTIVE =
  "hover:-translate-y-0.5 hover:border-input hover:shadow-[0_6px_20px_-12px_rgb(0_0_0/0.5)] has-[:focus-visible]:border-ring";

function StatusLine({ status }: { status: SourceItem["status"] }) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
        <IconCircleCheck size={13} stroke={2} />
        Active
      </span>
    );
  }

  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
        <IconAlertTriangle size={13} stroke={2} />
        Error
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
      <IconCircleDashed size={13} stroke={2} />
      Disabled
    </span>
  );
}

interface SourceCardProps {
  source: SourceItem;
  toolCount: number;
  actions: ReadonlyArray<MenuItemSpec>;
  onOpen: () => void;
}

export function SourceCard({ source, toolCount, actions, onOpen }: SourceCardProps) {
  const hint = source.config.kind === "mcp_remote" ? source.config.url : "";

  return (
    <div
      className={`${CARD} ${INTERACTIVE} ${source.status === "error" ? "border-destructive/30" : "border-border"} ${source.status === "disabled" ? "opacity-70 hover:opacity-100" : ""}`}
    >
      <Button
        variant="ghost"
        aria-label={`Open ${source.name}`}
        onClick={onOpen}
        className="absolute inset-0 h-auto rounded-lg border-0 hover:bg-transparent active:translate-y-0"
      />
      <SourceMark slug={source.slug} name={source.name} hint={hint} />
      <div className="pointer-events-none min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium text-foreground">{source.name}</span>
          {source.hasSecrets ? (
            <IconLock
              size={13}
              stroke={1.75}
              className="shrink-0 text-muted-foreground"
              aria-label="Has encrypted secrets"
            />
          ) : null}
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
            <IconTool size={13} stroke={1.6} />
            {toolCount} {toolCount === 1 ? "tool" : "tools"}
          </span>
          <span className="truncate font-mono text-xs">{describeSourceTarget(source.config)}</span>
        </div>
      </div>
      <div className="relative z-10 flex flex-col items-end justify-between gap-3 self-stretch">
        {actions.length > 0 ? (
          <Menu
            trigger={
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Actions for ${source.name}`}
                className="-mt-1 -mr-1.5"
              >
                <IconDots size={15} stroke={1.75} />
              </Button>
            }
            items={actions}
          />
        ) : (
          <span />
        )}
        <span className="pointer-events-none">
          <StatusLine status={source.status} />
        </span>
      </div>
    </div>
  );
}

interface GhostCardProps {
  icon: ReactNode;
  title: string;
  subtitle: ReactNode;
  onClick: () => void;
  actionLabel: string;
}

export function GhostCard({ icon, title, subtitle, onClick, actionLabel }: GhostCardProps) {
  return (
    <div
      className={`${CARD} ${INTERACTIVE} border-dashed border-border bg-transparent hover:bg-card`}
    >
      <Button
        variant="ghost"
        aria-label={actionLabel}
        onClick={onClick}
        className="absolute inset-0 h-auto rounded-lg border-0 hover:bg-transparent active:translate-y-0"
      />
      <span className="pointer-events-none flex size-10 shrink-0 items-center justify-center rounded-md border border-dashed border-input text-muted-foreground transition-colors group-hover:border-primary/50 group-hover:text-primary">
        {icon}
      </span>
      <div className="pointer-events-none min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-medium text-foreground">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
      <span className="pointer-events-none inline-flex items-center gap-1 self-end text-xs font-medium text-primary opacity-80 transition-opacity group-hover:opacity-100">
        <IconPlus size={13} stroke={2} />
        Add
      </span>
    </div>
  );
}
