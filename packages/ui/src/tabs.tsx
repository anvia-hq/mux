import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ReactNode } from "react";

export interface TabItem<Value extends string> {
  value: Value;
  label: ReactNode;
}

export interface TabsProps<Value extends string> {
  value: Value;
  onValueChange: (value: Value) => void;
  items: ReadonlyArray<TabItem<Value>>;
  className?: string;
}

export function Tabs<Value extends string>({
  value,
  onValueChange,
  items,
  className = "",
}: TabsProps<Value>) {
  return (
    <BaseTabs.Root
      value={value}
      onValueChange={(next) => {
        const match = items.find((item) => item.value === next);

        if (match) {
          onValueChange(match.value);
        }
      }}
      className={className}
    >
      <BaseTabs.List className="relative inline-flex h-8 items-center gap-0.5 rounded-md border border-border bg-muted p-0.5">
        {items.map((item) => (
          <BaseTabs.Tab
            key={item.value}
            value={item.value}
            className="relative z-10 inline-flex h-full cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[active]:text-foreground"
          >
            {item.label}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="absolute top-0.5 left-[var(--active-tab-left)] h-[calc(100%-4px)] w-[var(--active-tab-width)] rounded-sm border border-border bg-background shadow-sm transition-[left,width] duration-200 ease-out" />
      </BaseTabs.List>
    </BaseTabs.Root>
  );
}
