import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@mux/ui/table";
import { formatTimestamp } from "@/lib/format";
import { cacheStatusBadgeVariant } from "../cache-badge";
import type { ExecutionLogItem } from "../types";

const durationTone = (ms: number): string => {
  if (ms >= 2000) {
    return "text-destructive";
  }

  if (ms >= 500) {
    return "text-warning";
  }

  return "text-muted-foreground";
};

interface ExecutionsTableProps {
  logs: ExecutionLogItem[];
  onSelect?: (log: ExecutionLogItem) => void;
  compact?: boolean;
}

export function ExecutionsTable({ logs, onSelect, compact = false }: ExecutionsTableProps) {
  return (
    <Table>
      <TableHead>
        <tr>
          <TableHeaderCell className="w-6">
            <span className="sr-only">Status</span>
          </TableHeaderCell>
          <TableHeaderCell>Tool</TableHeaderCell>
          <TableHeaderCell>Cache</TableHeaderCell>
          <TableHeaderCell className="text-right">Duration</TableHeaderCell>
          {compact ? null : <TableHeaderCell>Arguments</TableHeaderCell>}
          <TableHeaderCell className="text-right">Time</TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {logs.map((log) => (
          <TableRow key={log.id}>
            <TableCell className="pr-0">
              <span
                role="img"
                aria-label={log.status}
                className={`block size-1.5 rounded-full ${log.status === "success" ? "bg-success" : "bg-destructive"}`}
              />
            </TableCell>
            <TableCell className="max-w-64">
              {onSelect ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onSelect(log)}
                  className="-ml-2 max-w-full justify-start px-2 font-mono text-xs text-foreground"
                >
                  <span className="truncate">{log.toolSlug}</span>
                </Button>
              ) : (
                <span className="truncate font-mono text-xs text-foreground">{log.toolSlug}</span>
              )}
            </TableCell>
            <TableCell>
              <Badge variant={cacheStatusBadgeVariant(log.cacheStatus)}>{log.cacheStatus}</Badge>
            </TableCell>
            <TableCell
              className={`text-right font-mono text-xs tabular-nums ${durationTone(log.durationMs)}`}
            >
              {log.durationMs}ms
            </TableCell>
            {compact ? null : (
              <TableCell className="max-w-72">
                <span className="block truncate font-mono text-xs text-muted-foreground">
                  {log.errorMessage ?? (log.argsSummary ? JSON.stringify(log.argsSummary) : "—")}
                </span>
              </TableCell>
            )}
            <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground">
              {formatTimestamp(log.createdAt)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
