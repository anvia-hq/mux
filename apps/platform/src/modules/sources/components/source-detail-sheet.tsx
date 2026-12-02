import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Sheet } from "@mux/ui/sheet";
import { IconPlayerPause, IconPlayerPlay, IconRefresh, IconTrash } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { formatTimestamp } from "@/lib/format";
import { CopyButton } from "@/modules/shell/components/copy-button";
import { Notice } from "@/modules/shell/components/notice";
import type { ToolItem } from "@/modules/tools/types";
import {
  describeSourceConfig,
  isSyncableSource,
  SOURCE_STATUS,
  sourceIconUrl,
} from "../source-meta";
import type { SourceItem } from "../types";
import { SourceMark } from "./source-mark";

const KIND_LABELS: Record<SourceItem["kind"], string> = {
  mcp_remote: "Remote MCP · Streamable HTTP",
  plugin_code: "Code plugin",
  skills: "Skills",
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] items-center gap-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm text-foreground">{children}</dd>
    </div>
  );
}

interface SourceDetailSheetProps {
  open: boolean;
  source: SourceItem | null;
  tools: ToolItem[];
  isAdmin: boolean;
  isBusy: boolean;
  onClose: () => void;
  onSync: (source: SourceItem) => void;
  onToggle: (source: SourceItem) => void;
  onDelete: (source: SourceItem) => void;
}

export function SourceDetailSheet({
  open,
  source,
  tools,
  isAdmin,
  isBusy,
  onClose,
  onSync,
  onToggle,
  onDelete,
}: SourceDetailSheetProps) {
  if (!source) {
    return (
      <Sheet open={false} onOpenChange={onClose} title="Source">
        {null}
      </Sheet>
    );
  }

  const status = SOURCE_STATUS[source.status];
  const target = describeSourceConfig(source.config);
  const hint = source.config.kind === "mcp_remote" ? source.config.url : "";
  const isDisabled = source.status === "disabled";

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      title={source.name}
      description={<span className="font-mono">{source.slug}</span>}
      footer={
        isAdmin ? (
          <>
            <Button
              variant="ghost"
              className="mr-auto text-destructive hover:text-destructive"
              onClick={() => onDelete(source)}
            >
              <IconTrash size={14} stroke={1.75} />
              Delete
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={() => onToggle(source)}>
              {isDisabled ? (
                <IconPlayerPlay size={14} stroke={1.75} />
              ) : (
                <IconPlayerPause size={14} stroke={1.75} />
              )}
              {isDisabled ? "Enable" : "Disable"}
            </Button>
            {isSyncableSource(source.config) ? (
              <Button disabled={isBusy} onClick={() => onSync(source)}>
                <IconRefresh size={14} stroke={1.75} />
                Sync tools
              </Button>
            ) : null}
          </>
        ) : null
      }
    >
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <SourceMark
            slug={source.slug}
            name={source.name}
            hint={hint}
            iconUrl={sourceIconUrl(source)}
            size="lg"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={status.variant} dot>
              {status.label}
            </Badge>
            {source.hasSecrets ? <Badge variant="default">encrypted secrets</Badge> : null}
          </div>
        </div>

        {source.lastError ? <Notice>{source.lastError}</Notice> : null}

        {source.description ? (
          <p className="text-sm leading-relaxed text-muted-foreground">{source.description}</p>
        ) : null}

        <dl className="divide-y divide-border border-y border-border">
          <Row label="Kind">{KIND_LABELS[source.kind]}</Row>
          <Row label="Target">
            <span className="flex items-center gap-1">
              <code className="truncate font-mono text-xs">{target}</code>
              <CopyButton value={target} />
            </span>
          </Row>
          {source.config.kind === "plugin_code" ? (
            <Row label="Version">
              <span className="font-mono text-xs">v{source.config.version}</span>
            </Row>
          ) : null}
          <Row label="Last synced">{formatTimestamp(source.lastSyncedAt)}</Row>
          <Row label="Added">{formatTimestamp(source.createdAt)}</Row>
        </dl>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium text-foreground">
              Tools <span className="text-muted-foreground tabular-nums">{tools.length}</span>
            </h3>
            <Link
              to="/tools"
              search={{ source: source.id }}
              className="text-xs text-foreground underline decoration-muted-foreground/40 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              Manage cache policies
            </Link>
          </div>
          {tools.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
              No tools synced from this source yet.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {tools.map((tool) => (
                <li key={tool.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-foreground">{tool.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {tool.description || "No description"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {tool.cachePolicy.mode !== "off" ? (
                      <Badge variant="default">{tool.cachePolicy.ttlSeconds}s</Badge>
                    ) : null}
                    {!tool.enabled ? <Badge variant="muted">off</Badge> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  );
}
