import { Button } from "@mux/ui/button";
import { Input } from "@mux/ui/input";
import { IconPlus, IconSearch } from "@tabler/icons-react";
import { useState } from "react";
import type { EndpointItem } from "../types";

interface EndpointSidebarProps {
  endpoints: EndpointItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  isAdmin: boolean;
  isLoading: boolean;
  onCreate: () => void;
}

const SEARCH_THRESHOLD = 6;

export function EndpointSidebar({
  endpoints,
  selectedId,
  onSelect,
  isAdmin,
  isLoading,
  onCreate,
}: EndpointSidebarProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const visible = q
    ? endpoints.filter((ep) => `${ep.name} ${ep.slug}`.toLowerCase().includes(q))
    : endpoints;

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-sidebar/60 lg:flex">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border pr-2 pl-4">
        <h1 className="text-sm font-semibold text-foreground">Endpoints</h1>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {endpoints.length}
        </span>
        {isAdmin ? (
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto size-8"
            aria-label="New endpoint"
            title="New endpoint"
            onClick={onCreate}
          >
            <IconPlus size={16} stroke={1.75} />
          </Button>
        ) : null}
      </div>

      {endpoints.length >= SEARCH_THRESHOLD ? (
        <div className="relative shrink-0 px-2 pt-2">
          <IconSearch
            size={13}
            stroke={1.75}
            className="pointer-events-none absolute top-1/2 left-4.5 mt-1 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Search endpoints"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            className="h-8 pl-7 text-xs"
          />
        </div>
      ) : null}

      <nav aria-label="Endpoints" className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {isLoading
          ? [0, 1, 2].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-md bg-muted/60" />
            ))
          : null}

        {!isLoading && endpoints.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">No endpoints yet.</p>
        ) : null}

        {!isLoading && endpoints.length > 0 && visible.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">No matches.</p>
        ) : null}

        {visible.map((ep) => {
          const isActive = ep.id === selectedId;

          return (
            <Button
              key={ep.id}
              variant="ghost"
              aria-current={isActive ? "page" : undefined}
              onClick={() => onSelect(ep.id)}
              className={`h-auto w-full flex-col items-stretch gap-0.5 px-2.5 py-2 text-left ${
                isActive ? "bg-accent text-foreground hover:bg-accent" : "text-muted-foreground"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`size-1.5 shrink-0 rounded-full ${ep.enabled ? "bg-success" : "bg-muted-foreground/40"}`}
                />
                <span
                  className={`truncate text-sm ${isActive ? "font-medium text-foreground" : "text-foreground/85"}`}
                >
                  {ep.name}
                </span>
                <span className="ml-auto shrink-0 rounded-sm border border-border px-1 font-mono text-[0.625rem] leading-4 text-muted-foreground">
                  {ep.mode}
                </span>
              </span>
              <span className="truncate pl-3.5 font-mono text-xs text-muted-foreground">
                /mcp/{ep.slug}
              </span>
            </Button>
          );
        })}
      </nav>

      <p className="shrink-0 border-t border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        Each endpoint is one scoped MCP URL an agent connects to.
      </p>
    </aside>
  );
}
