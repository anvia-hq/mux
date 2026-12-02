import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentPropsWithoutRef } from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "destructive";
type ButtonSize = "sm" | "md" | "icon";

export interface ButtonProps extends Omit<
  ComponentPropsWithoutRef<typeof BaseButton>,
  "className"
> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

const VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-foreground border border-transparent hover:bg-primary/90 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  secondary:
    "bg-secondary text-secondary-foreground border border-border hover:bg-accent hover:border-input",
  outline: "bg-transparent text-foreground border border-border hover:bg-accent",
  ghost:
    "bg-transparent text-muted-foreground border border-transparent hover:text-foreground hover:bg-accent",
  destructive:
    "bg-destructive text-destructive-foreground border border-transparent hover:bg-destructive/90",
};

const SIZE_STYLES: Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-xs gap-1.5",
  md: "h-8 px-3 text-sm gap-2",
  icon: "h-7 w-7 text-xs",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <BaseButton
      {...props}
      className={`inline-flex shrink-0 cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-md font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-[disabled]:pointer-events-none data-[disabled]:opacity-50 ${VARIANT_STYLES[variant]} ${SIZE_STYLES[size]} ${className}`}
    />
  );
}
