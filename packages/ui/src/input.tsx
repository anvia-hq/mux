import { Input as BaseInput } from "@base-ui/react/input";
import type { ComponentPropsWithoutRef } from "react";

export interface InputProps extends Omit<ComponentPropsWithoutRef<typeof BaseInput>, "className"> {
  className?: string;
}

export function Input({ className = "", ...props }: InputProps) {
  return (
    <BaseInput
      {...props}
      className={`h-8 w-full px-2.5 rounded-md border border-input bg-background text-sm text-foreground transition-colors placeholder:text-muted-foreground/70 hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    />
  );
}
