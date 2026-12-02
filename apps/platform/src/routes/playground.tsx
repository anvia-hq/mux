import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "@/modules/auth/hooks/use-session";
import { PlaygroundPanel } from "@/modules/playground/components/playground-panel";
import { AdminRequired } from "@/modules/shell/components/admin-required";

function Page() {
  const { user } = useSession();

  if (user?.role !== "admin") {
    return <AdminRequired what="run tools in the playground" />;
  }

  return <PlaygroundPanel />;
}

export const Route = createFileRoute("/playground")({ component: Page });
