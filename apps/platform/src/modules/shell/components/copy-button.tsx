import { Button } from "@mux/ui/button";
import { notify } from "@mux/ui/toast";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/errors";

interface CopyButtonProps {
  value: string;
  label?: string;
  variant?: "secondary" | "ghost";
}

export function CopyButton({ value, label, variant = "ghost" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timer = window.setTimeout(() => setCopied(false), 1600);

    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard is unavailable in this browser context.");
      }

      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch (error) {
      notify("error", "Copy failed", errorMessage(error, "Could not copy to the clipboard."));
    }
  };

  const Icon = copied ? IconCheck : IconCopy;

  return (
    <Button
      type="button"
      size={label ? "sm" : "icon"}
      variant={variant}
      aria-label={label ? undefined : "Copy to clipboard"}
      onClick={() => void handleCopy()}
    >
      <Icon size={14} stroke={1.75} className={copied ? "text-success" : undefined} />
      {label ? <span>{copied ? "Copied" : label}</span> : null}
    </Button>
  );
}
