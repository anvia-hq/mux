import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "@/modules/auth/hooks/use-session";
import { ToolsPanel } from "@/modules/tools/components/tools-panel";

function ToolsPage() {
  const { user } = useSession();
  const { source } = Route.useSearch();

  return <ToolsPanel isAdmin={user?.role === "admin"} sourceFilter={source ?? ""} />;
}

export const Route = createFileRoute("/tools")({
  validateSearch: (search: Record<string, unknown>): { source?: string } =>
    typeof search.source === "string" && search.source.length > 0 ? { source: search.source } : {},
  component: ToolsPage,
});
