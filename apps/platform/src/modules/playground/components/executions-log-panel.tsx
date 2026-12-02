import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Card } from "@mux/ui/card";
import { Sheet } from "@mux/ui/sheet";
import { Tabs } from "@mux/ui/tabs";
import { IconActivity, IconRefresh } from "@tabler/icons-react";
import { useState, type ReactNode } from "react";
import { errorMessage } from "@/lib/errors";
import { formatTimestamp } from "@/lib/format";
import { EmptyState } from "@/modules/shell/components/empty-state";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { cacheStatusBadgeVariant } from "../cache-badge";
import { useExecutions } from "../hooks/use-playground";
import type { ExecutionLogItem } from "../types";
import { ExecutionsTable } from "./executions-table";

type LogFilter = "all" | "errors" | "cached";

const matchesFilter = (log: ExecutionLogItem, filter: LogFilter): boolean => {
  if (filter === "errors") {
    return log.status !== "success";
  }

  if (filter === "cached") {
    return log.cacheStatus === "hit" || log.cacheStatus === "stale";
  }

  return true;
};

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] items-center gap-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm text-foreground">{children}</dd>
    </div>
  );
}

export function ExecutionsLogPanel() {
  const { data: logs = [], isPending, error, refetch, isFetching } = useExecutions(50);
  const [filter, setFilter] = useState<LogFilter>("all");
  const [selected, setSelected] = useState<ExecutionLogItem | null>(null);

  const visible = logs.filter((log) => matchesFilter(log, filter));
  const errorCount = logs.filter((log) => log.status !== "success").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Execution logs"
        description="The last 50 gateway and playground calls. Sensitive arguments are redacted before they are stored."
        actions={
          <Button variant="secondary" disabled={isFetching} onClick={() => void refetch()}>
            <IconRefresh size={14} stroke={1.75} className={isFetching ? "animate-spin" : ""} />
            Refresh
          </Button>
        }
      />

      {error ? (
        <Notice>Failed to load execution logs: {errorMessage(error, "Unknown error")}</Notice>
      ) : null}

      <Tabs
        value={filter}
        onValueChange={setFilter}
        items={[
          { value: "all", label: `All ${logs.length}` },
          { value: "errors", label: `Errors ${errorCount}` },
          { value: "cached", label: "Cache hits" },
        ]}
      />

      {isPending ? (
        <div className="h-64 animate-pulse rounded-lg border border-border bg-card" />
      ) : null}

      {!isPending && !error && visible.length === 0 ? (
        <EmptyState
          icon={IconActivity}
          title={logs.length === 0 ? "No executions yet" : "Nothing matches this filter"}
          description={
            logs.length === 0
              ? "Calls appear here once an agent uses an endpoint or you run a tool in the playground."
              : "Switch back to All to see every call."
          }
        />
      ) : null}

      {!isPending && visible.length > 0 ? (
        <Card className="overflow-hidden">
          <ExecutionsTable logs={visible} onSelect={setSelected} />
        </Card>
      ) : null}

      <Sheet
        open={selected !== null}
        onOpenChange={(next) => {
          if (!next) {
            setSelected(null);
          }
        }}
        title="Execution"
        description={<span className="font-mono">{selected?.toolSlug}</span>}
      >
        {selected ? (
          <div className="space-y-5">
            {selected.errorMessage ? <Notice>{selected.errorMessage}</Notice> : null}
            <dl className="divide-y divide-border border-y border-border">
              <DetailRow label="Status">
                <Badge variant={selected.status === "success" ? "success" : "destructive"} dot>
                  {selected.status}
                </Badge>
              </DetailRow>
              <DetailRow label="Cache">
                <Badge variant={cacheStatusBadgeVariant(selected.cacheStatus)}>
                  {selected.cacheStatus}
                </Badge>
              </DetailRow>
              <DetailRow label="Duration">
                <span className="font-mono text-xs tabular-nums">{selected.durationMs}ms</span>
              </DetailRow>
              <DetailRow label="Time">{formatTimestamp(selected.createdAt)}</DetailRow>
              <DetailRow label="ID">
                <code className="truncate font-mono text-xs text-muted-foreground">
                  {selected.id}
                </code>
              </DetailRow>
            </dl>
            <div className="space-y-2">
              <h3 className="text-xs font-medium text-foreground">Arguments (redacted)</h3>
              <pre className="overflow-x-auto rounded-md border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground">
                {selected.argsSummary ? JSON.stringify(selected.argsSummary, null, 2) : "—"}
              </pre>
            </div>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
