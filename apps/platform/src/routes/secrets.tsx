import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "@/modules/auth/hooks/use-session";
import { SecretsPanel } from "@/modules/secrets/components/secrets-panel";

function SecretsPage() {
  const { user } = useSession();

  if (user?.role !== "admin") {
    return (
      <div className="rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
        Admin access is required to manage shared secrets.
      </div>
    );
  }

  return <SecretsPanel />;
}

export const Route = createFileRoute("/secrets")({ component: SecretsPage });
