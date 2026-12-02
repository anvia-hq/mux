import { Switch as BaseSwitch } from "@base-ui/react/switch";
import type { ComponentPropsWithoutRef } from "react";

export interface SwitchProps extends Omit<
  ComponentPropsWithoutRef<typeof BaseSwitch.Root>,
  "className"
> {
  className?: string;
}

export function Switch({ className = "", ...props }: SwitchProps) {
  return (
    <BaseSwitch.Root
      {...props}
      className={`inline-flex h-[18px] w-8 shrink-0 cursor-pointer items-center rounded-full border border-input bg-muted p-px transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[checked]:border-primary data-[checked]:bg-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 ${className}`}
    >
      <BaseSwitch.Thumb className="block size-3.5 rounded-full bg-foreground/80 shadow-sm transition-transform duration-150 ease-out data-[checked]:translate-x-3.5 data-[checked]:bg-primary-foreground" />
    </BaseSwitch.Root>
  );
}
