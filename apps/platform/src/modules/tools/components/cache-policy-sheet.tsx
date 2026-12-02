import type { ToolCacheMode, ToolCachePolicy } from "@mux/core/types";
import { Button } from "@mux/ui/button";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Input } from "@mux/ui/input";
import { Select } from "@mux/ui/select";
import { Sheet } from "@mux/ui/sheet";
import { Switch } from "@mux/ui/switch";
import { notify } from "@mux/ui/toast";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/errors";
import { parseCommaTags } from "@/lib/format";
import { Notice } from "@/modules/shell/components/notice";
import { useTools } from "../hooks/use-tools";
import type { ToolItem } from "../types";

const CACHE_MODES: ReadonlyArray<{ value: ToolCacheMode; label: string }> = [
  { value: "off", label: "Off" },
  { value: "ttl", label: "TTL" },
  { value: "stale_while_revalidate", label: "Stale-while-revalidate" },
];

const isCacheMode = (value: string): value is ToolCacheMode =>
  CACHE_MODES.some((mode) => mode.value === value);

export function CachePolicySheet({
  tool,
  onClose,
}: {
  tool: ToolItem | null;
  onClose: () => void;
}) {
  const { updateTool } = useTools();
  const [cacheMode, setCacheMode] = useState<ToolCacheMode>("off");
  const [ttlSeconds, setTtlSeconds] = useState("60");
  const [staleSeconds, setStaleSeconds] = useState("60");
  const [allowBypass, setAllowBypass] = useState(true);
  const [tagsInput, setTagsInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!tool) {
      return;
    }

    setCacheMode(tool.cachePolicy.mode);
    setTtlSeconds(String(tool.cachePolicy.ttlSeconds));
    setStaleSeconds(String(tool.cachePolicy.staleSeconds ?? tool.cachePolicy.ttlSeconds));
    setAllowBypass(tool.cachePolicy.allowBypass !== false);
    setTagsInput((tool.cachePolicy.tags ?? []).join(", "));
    setFormError(null);
  }, [tool]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!tool) {
      return;
    }

    const parsedTtl = Number.parseInt(ttlSeconds, 10);

    if (!Number.isInteger(parsedTtl) || parsedTtl < 1 || parsedTtl > 86_400) {
      setFormError("TTL must be a whole number between 1 and 86400 seconds.");

      return;
    }

    let parsedStale: number | undefined;

    if (cacheMode === "stale_while_revalidate") {
      const candidate = Number.parseInt(staleSeconds, 10);

      if (!Number.isInteger(candidate) || candidate < 0 || candidate > 86_400) {
        setFormError("Stale window must be a whole number between 0 and 86400 seconds.");

        return;
      }

      parsedStale = candidate;
    }

    const tags = parseCommaTags(tagsInput);
    const nextPolicy: ToolCachePolicy = { mode: cacheMode, ttlSeconds: parsedTtl, allowBypass };

    if (parsedStale !== undefined) {
      nextPolicy.staleSeconds = parsedStale;
    }

    if (tool.cachePolicy.maxPayloadBytes !== undefined) {
      nextPolicy.maxPayloadBytes = tool.cachePolicy.maxPayloadBytes;
    }

    if (tags.length > 0) {
      nextPolicy.tags = tags;
    }

    try {
      await updateTool.mutateAsync({ id: tool.id, cachePolicy: nextPolicy });
      notify("success", "Cache policy saved", `Stale entries for ${tool.slug} were invalidated.`);
      onClose();
    } catch (error) {
      setFormError(errorMessage(error, "Failed to update cache policy."));
    }
  };

  const cacheOff = cacheMode === "off";

  return (
    <Sheet
      open={tool !== null}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      title="Cache policy"
      description={<span className="font-mono">{tool?.slug}</span>}
    >
      <Form onSubmit={handleSave} className="space-y-4">
        {formError ? <Notice>{formError}</Notice> : null}
        <Field label="Mode" hint="Results are stored in Redis, keyed by the canonical arguments.">
          <Select
            value={cacheMode}
            onChange={(event) => {
              if (isCacheMode(event.target.value)) {
                setCacheMode(event.target.value);
              }
            }}
          >
            {CACHE_MODES.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="TTL (seconds)">
            <Input
              type="number"
              min={1}
              max={86400}
              disabled={cacheOff}
              value={ttlSeconds}
              onChange={(event) => setTtlSeconds(event.target.value)}
              className="font-mono"
            />
          </Field>
          {cacheMode === "stale_while_revalidate" ? (
            <Field label="Stale window (seconds)">
              <Input
                type="number"
                min={0}
                max={86400}
                value={staleSeconds}
                onChange={(event) => setStaleSeconds(event.target.value)}
                className="font-mono"
              />
            </Field>
          ) : null}
        </div>
        <Field label="Tags" hint="Comma-separated. Purge every result with a tag at once.">
          <Input
            disabled={cacheOff}
            value={tagsInput}
            onChange={(event) => setTagsInput(event.target.value)}
            placeholder="github:issues"
            className="font-mono"
          />
        </Field>
        <div className="flex items-center justify-between gap-4 rounded-md border border-border px-3 py-2.5">
          <div>
            <p className="text-xs font-medium text-foreground">Allow bypass</p>
            <p className="text-xs text-muted-foreground">Callers may skip the cache per request.</p>
          </div>
          <Switch
            aria-label="Allow cache bypass"
            checked={allowBypass}
            onCheckedChange={setAllowBypass}
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={updateTool.isPending}>
            {updateTool.isPending ? "Saving..." : "Save policy"}
          </Button>
        </div>
      </Form>
    </Sheet>
  );
}
