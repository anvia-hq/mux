import { Collapsible as BaseCollapsible } from "@base-ui/react/collapsible";
import type { ReactNode } from "react";

export interface CollapsibleProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
}

export function Collapsible({
  open,
  onOpenChange,
  trigger,
  aside = null,
  children,
  className = "",
  headerClassName = "",
}: CollapsibleProps) {
  return (
    <BaseCollapsible.Root
      open={open}
      onOpenChange={(next) => onOpenChange(next)}
      className={className}
    >
      <div className={`flex items-center gap-3 ${headerClassName}`}>
        <BaseCollapsible.Trigger className="group/trigger flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-data-[panel-open]/trigger:rotate-90"
          >
            <path
              d="M6 4l4 4-4 4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {trigger}
        </BaseCollapsible.Trigger>
        {aside}
      </div>
      <BaseCollapsible.Panel className="h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-200 ease-out data-[ending-style]:h-0 data-[starting-style]:h-0">
        {children}
      </BaseCollapsible.Panel>
    </BaseCollapsible.Root>
  );
}
