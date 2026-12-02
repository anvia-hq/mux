import { Field as BaseField } from "@base-ui/react/field";
import type { TextareaHTMLAttributes } from "react";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({ className = "", ...props }: TextareaProps) {
  return (
    <BaseField.Control
      render={
        <textarea
          {...props}
          className={`w-full px-2.5 py-2 leading-relaxed rounded-md border border-input bg-background text-sm text-foreground transition-colors placeholder:text-muted-foreground/70 hover:border-muted-foreground/40 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
        />
      }
    />
  );
}
