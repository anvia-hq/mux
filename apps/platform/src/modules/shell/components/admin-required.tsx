import { IconLock } from "@tabler/icons-react";
import { EmptyState } from "./empty-state";

export function AdminRequired({ what }: { what: string }) {
  return (
    <EmptyState
      icon={IconLock}
      title="Admin access required"
      description={`Ask a workspace admin to ${what}, or to promote your account.`}
    />
  );
}
