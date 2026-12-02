import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "@/modules/auth/hooks/use-session";
import { UsersPanel } from "@/modules/users/components/users-panel";
import { AdminRequired } from "@/modules/shell/components/admin-required";

function Page() {
  const { user } = useSession();

  if (user?.role !== "admin") {
    return <AdminRequired what="manage workspace users" />;
  }

  return <UsersPanel />;
}

export const Route = createFileRoute("/users")({ component: Page });
