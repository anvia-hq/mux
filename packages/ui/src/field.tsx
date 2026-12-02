import { Field as BaseField } from "@base-ui/react/field";
import type { ReactNode } from "react";

export interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function Field({ label, hint, error, children, className = "" }: FieldProps) {
  return (
    <BaseField.Root
      invalid={error ? true : undefined}
      className={`flex flex-col gap-1.5 ${className}`}
    >
      <BaseField.Label className="text-xs font-medium text-foreground">{label}</BaseField.Label>
      {children}
      {error ? (
        <BaseField.Error match role="alert" className="text-xs text-destructive">
          {error}
        </BaseField.Error>
      ) : null}
      {hint && !error ? (
        <BaseField.Description className="text-xs text-muted-foreground">
          {hint}
        </BaseField.Description>
      ) : null}
    </BaseField.Root>
  );
}
