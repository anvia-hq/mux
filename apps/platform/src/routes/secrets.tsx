import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "@/modules/auth/hooks/use-session";
import { SecretsPanel } from "@/modules/secrets/components/secrets-panel";
import { AdminRequired } from "@/modules/shell/components/admin-required";

function Page() {
  const { user } = useSession();

  if (user?.role !== "admin") {
    return <AdminRequired what="manage shared secrets" />;
  }

  return <SecretsPanel />;
}

export const Route = createFileRoute("/secrets")({ component: Page });
