import { Card, CardHeader, CardTitle } from "@mux/ui/card";
import { Select } from "@mux/ui/select";
import { IconArrowRight, IconCheck } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useApiKeys } from "@/modules/api-keys/hooks/use-api-keys";
import { useEndpoints } from "@/modules/endpoints/hooks/use-endpoints";
import { ExecutionsTable } from "@/modules/playground/components/executions-table";
import { useExecutions } from "@/modules/playground/hooks/use-playground";
import { CopyButton } from "@/modules/shell/components/copy-button";
import { PageHeader } from "@/modules/shell/components/page-header";
import { SourceMark } from "@/modules/sources/components/source-mark";
import { useSources } from "@/modules/sources/hooks/use-sources";
import { sourceIconUrl } from "@/modules/sources/source-meta";
import { useTools } from "@/modules/tools/hooks/use-tools";

const STATUS_DOT = {
  active: "bg-success",
  error: "bg-destructive",
  disabled: "bg-muted-foreground/50",
} as const;

function Stat({ label, value, detail }: { label: string; value: ReactNode; detail: ReactNode }) {
  return (
    <div className="space-y-1.5 px-4 py-3.5">
      <p className="font-mono text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function SetupStep({
  index,
  done,
  title,
  to,
  cta,
}: {
  index: number;
  done: boolean;
  title: string;
  to: "/sources" | "/endpoints" | "/api-keys";
  cta: string;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span
        className={`flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs ${
          done
            ? "border-success/40 bg-success/10 text-success"
            : "border-border text-muted-foreground"
        }`}
      >
        {done ? <IconCheck size={13} stroke={2.25} /> : index}
      </span>
      <span
        className={`flex-1 text-sm ${done ? "text-muted-foreground line-through decoration-muted-foreground/40" : "text-foreground"}`}
      >
        {title}
      </span>
      {done ? null : (
        <Link
          to={to}
          className="group inline-flex items-center gap-1 text-xs font-medium text-foreground"
        >
          {cta}
          <IconArrowRight
            size={13}
            stroke={2}
            className="transition-transform group-hover:translate-x-0.5"
          />
        </Link>
      )}
    </li>
  );
}

export function OverviewPanel() {
  const { sources } = useSources(false);
  const { tools } = useTools();
  const { endpoints } = useEndpoints(null);
  const { apiKeys } = useApiKeys();
  const { data: logs = [] } = useExecutions(50);
  const [snippetEndpointId, setSnippetEndpointId] = useState("");

  let cacheableCalls = 0;
  let cacheHits = 0;
  let errors = 0;
  let totalDuration = 0;

  for (const log of logs) {
    totalDuration += log.durationMs;

    if (log.status !== "success") {
      errors += 1;
    }

    if (log.cacheStatus !== "disabled" && log.cacheStatus !== "bypass") {
      cacheableCalls += 1;

      if (log.cacheStatus === "hit" || log.cacheStatus === "stale") {
        cacheHits += 1;
      }
    }
  }

  const hitRate = cacheableCalls > 0 ? Math.round((cacheHits / cacheableCalls) * 100) : null;
  const avgLatency = logs.length > 0 ? Math.round(totalDuration / logs.length) : null;
  const sourceErrors = sources.filter((source) => source.status === "error").length;
  const enabledTools = tools.filter((tool) => tool.enabled).length;
  const liveEndpoints = endpoints.filter((endpoint) => endpoint.enabled).length;
  const activeKeys = apiKeys.filter((key) => !key.revokedAt).length;

  const toolCountBySource = new Map<string, number>();

  for (const tool of tools) {
    toolCountBySource.set(tool.sourceId, (toolCountBySource.get(tool.sourceId) ?? 0) + 1);
  }

  const setupDone = sources.length > 0 && endpoints.length > 0 && activeKeys > 0;
  const snippetEndpoint =
    endpoints.find((endpoint) => endpoint.id === snippetEndpointId) ?? endpoints[0] ?? null;
  const snippet = JSON.stringify(
    {
      mcpServers: {
        [snippetEndpoint?.slug ?? "alphax"]: {
          url: `${window.location.origin}/mcp/${snippetEndpoint?.slug ?? "<endpoint-slug>"}`,
          headers: { Authorization: "Bearer ax_live_..." },
        },
      },
    },
    null,
    2,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={
          <>
            Gateway live at{" "}
            <code className="font-mono text-foreground">{window.location.origin}/mcp</code>
          </>
        }
      />

      {setupDone ? null : (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Get an agent connected</CardTitle>
            <span className="font-mono text-xs text-muted-foreground">
              {[sources.length > 0, endpoints.length > 0, activeKeys > 0].filter(Boolean).length}/3
            </span>
          </CardHeader>
          <ol className="divide-y divide-border">
            <SetupStep
              index={1}
              done={sources.length > 0}
              title="Connect an MCP server or register a code plugin"
              to="/sources"
              cta="Add source"
            />
            <SetupStep
              index={2}
              done={endpoints.length > 0}
              title="Create an endpoint and attach tools to it"
              to="/endpoints"
              cta="New endpoint"
            />
            <SetupStep
              index={3}
              done={activeKeys > 0}
              title="Issue an API key for your agent"
              to="/api-keys"
              cta="Issue key"
            />
          </ol>
        </Card>
      )}

      <Card className="grid grid-cols-2 divide-border max-lg:[&>*:nth-child(-n+2)]:border-b lg:grid-cols-4 lg:divide-x [&>*:nth-child(odd)]:border-r lg:[&>*:nth-child(odd)]:border-r-0">
        <Stat
          label="Sources"
          value={sources.length}
          detail={
            sourceErrors > 0 ? (
              <span className="text-destructive">{sourceErrors} failing</span>
            ) : (
              "all healthy"
            )
          }
        />
        <Stat label="Tools" value={tools.length} detail={`${enabledTools} enabled`} />
        <Stat label="Endpoints" value={endpoints.length} detail={`${liveEndpoints} live`} />
        <Stat
          label="Cache hit rate"
          value={hitRate === null ? "—" : `${hitRate}%`}
          detail={avgLatency === null ? "no calls yet" : `avg ${avgLatency}ms · ${errors} errors`}
        />
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Recent executions</CardTitle>
            <Link
              to="/logs"
              className="text-xs text-foreground underline decoration-muted-foreground/40 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              All logs
            </Link>
          </CardHeader>
          {logs.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-muted-foreground">
              No calls yet. Run a tool in the playground or connect an agent.
            </p>
          ) : (
            <ExecutionsTable logs={logs.slice(0, 8)} compact />
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Sources</CardTitle>
            <Link
              to="/sources"
              className="text-xs text-foreground underline decoration-muted-foreground/40 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              Manage
            </Link>
          </CardHeader>
          {sources.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-muted-foreground">
              No sources connected.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {sources.slice(0, 7).map((source) => (
                <li key={source.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="-m-1.5 scale-75">
                    <SourceMark
                      slug={source.slug}
                      name={source.name}
                      hint={source.config.kind === "mcp_remote" ? source.config.url : ""}
                      iconUrl={sourceIconUrl(source)}
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                    {source.name}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {toolCountBySource.get(source.id) ?? 0}
                  </span>
                  <span
                    role="img"
                    aria-label={source.status}
                    className={`size-1.5 rounded-full ${STATUS_DOT[source.status]}`}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Connect an MCP client</CardTitle>
          <div className="flex items-center gap-2">
            {endpoints.length > 1 ? (
              <div className="w-48">
                <Select
                  aria-label="Endpoint for the snippet"
                  value={snippetEndpoint?.id ?? ""}
                  onChange={(event) => setSnippetEndpointId(event.target.value)}
                  className="h-7 text-xs"
                >
                  {endpoints.map((endpoint) => (
                    <option key={endpoint.id} value={endpoint.id}>
                      /mcp/{endpoint.slug}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <CopyButton value={snippet} label="Copy config" variant="secondary" />
          </div>
        </CardHeader>
        <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-muted-foreground">
          {snippet}
        </pre>
      </Card>
    </div>
  );
}
