import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@mux/ui/card";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Select } from "@mux/ui/select";
import { Switch } from "@mux/ui/switch";
import { Tabs } from "@mux/ui/tabs";
import { Textarea } from "@mux/ui/textarea";
import { IconPlayerPlay } from "@tabler/icons-react";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/errors";
import { parseJsonObject } from "@/lib/format";
import { CopyButton } from "@/modules/shell/components/copy-button";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { useSources } from "@/modules/sources/hooks/use-sources";
import { useTools } from "@/modules/tools/hooks/use-tools";
import type { ToolItem } from "@/modules/tools/types";
import { cacheStatusBadgeVariant } from "../cache-badge";
import { usePlaygroundExecute } from "../hooks/use-playground";
import {
  buildArguments,
  defaultValues,
  extraArguments,
  fieldsFromSchema,
  valuesFromArguments,
  type FieldValues,
} from "../schema-form";
import type { PlaygroundExecuteOutput } from "../types";
import { SchemaFields } from "./schema-fields";

export function PlaygroundPanel() {
  const { tools, error: toolsError } = useTools();
  const { sources } = useSources(false);
  const executeMutation = usePlaygroundExecute();
  const [selectedToolId, setSelectedToolId] = useState("");
  const [argsJson, setArgsJson] = useState("{}");
  const [inputMode, setInputMode] = useState<"form" | "json">("form");
  const [fieldValues, setFieldValues] = useState<FieldValues>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [extraArgs, setExtraArgs] = useState<Record<string, unknown>>({});
  const [bypassCache, setBypassCache] = useState(false);
  const [output, setOutput] = useState<PlaygroundExecuteOutput | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedExists = tools.some((tool) => tool.id === selectedToolId);
  const effectiveToolId = selectedExists ? selectedToolId : (tools[0]?.id ?? "");
  const activeTool = tools.find((tool) => tool.id === effectiveToolId) ?? null;

  const fields = activeTool ? fieldsFromSchema(activeTool.inputSchema) : [];

  const activeSchema = activeTool?.inputSchema ?? null;
  const schemaKey = activeTool ? `${activeTool.id}:${activeTool.schemaHash}` : "";

  useEffect(() => {
    if (!activeSchema) {
      return;
    }

    setFieldValues(defaultValues(fieldsFromSchema(activeSchema), activeSchema));
    setFieldErrors({});
    setExtraArgs({});
    setArgsJson("{}");
  }, [schemaKey]);

  const switchMode = (next: "form" | "json") => {
    setErrorMsg(null);

    if (next === "json") {
      const built = buildArguments(fields, fieldValues);

      setFieldErrors(built.errors);

      if (Object.keys(built.errors).length > 0) {
        setErrorMsg("Fix the highlighted fields before switching to JSON.");

        return;
      }

      setArgsJson(JSON.stringify({ ...extraArgs, ...built.args }, null, 2));
      setInputMode("json");

      return;
    }

    try {
      const parsed = parseJsonObject(argsJson, "Arguments");

      setFieldValues(valuesFromArguments(fields, parsed));
      setExtraArgs(extraArguments(fields, parsed));
      setFieldErrors({});
      setInputMode("form");
    } catch (error) {
      setErrorMsg(errorMessage(error, "Arguments must be a JSON object."));
    }
  };

  const toolsBySource = new Map<string, ToolItem[]>();

  for (const tool of tools) {
    const list = toolsBySource.get(tool.sourceId) ?? [];

    list.push(tool);
    toolsBySource.set(tool.sourceId, list);
  }

  const sourceName = new Map(sources.map((source) => [source.id, source.name]));

  const run = async () => {
    if (executeMutation.isPending) {
      return;
    }

    setErrorMsg(null);

    try {
      if (!effectiveToolId) {
        throw new Error("Select a tool to execute.");
      }

      let parsedArgs: Record<string, unknown>;

      if (inputMode === "form") {
        const built = buildArguments(fields, fieldValues);

        setFieldErrors(built.errors);

        if (Object.keys(built.errors).length > 0) {
          throw new Error("Fix the highlighted fields.");
        }

        parsedArgs = { ...extraArgs, ...built.args };
      } else {
        parsedArgs = parseJsonObject(argsJson, "Arguments");
      }

      const res = await executeMutation.mutateAsync({
        toolId: effectiveToolId,
        arguments: parsedArgs,
        bypassCache,
      });

      setOutput(res);
    } catch (error) {
      setOutput(null);
      setErrorMsg(errorMessage(error, "Execution failed."));
    }
  };

  const handleRun = (event: FormEvent) => {
    event.preventDefault();
    void run();
  };

  const responseText = output ? JSON.stringify(output.result, null, 2) : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Playground"
        description="Call any tool directly. Arguments are validated against its JSON Schema, and the response shows cache status and latency."
      />

      {toolsError ? (
        <Notice>Failed to load tools: {errorMessage(toolsError, "Unknown error")}</Notice>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Request</CardTitle>
            <span className="font-mono text-xs text-muted-foreground">⌘ ↵ to run</span>
          </CardHeader>
          <CardContent>
            <Form
              onSubmit={handleRun}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  void run();
                }
              }}
              className="space-y-4"
            >
              <Field label="Tool">
                <Select
                  value={effectiveToolId}
                  onChange={(event) => {
                    setSelectedToolId(event.target.value);
                    setOutput(null);
                    setErrorMsg(null);
                  }}
                >
                  {tools.length === 0 ? <option value="">No tools available</option> : null}
                  {[...toolsBySource.entries()].map(([sourceId, groupTools]) => (
                    <optgroup key={sourceId} label={sourceName.get(sourceId) ?? "Unknown source"}>
                      {groupTools.map((tool) => (
                        <option key={tool.id} value={tool.id}>
                          {tool.slug}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              </Field>

              {activeTool ? (
                <details className="group rounded-md border border-border">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs text-muted-foreground hover:text-foreground">
                    <span>Input schema</span>
                    <span className="font-mono text-xs group-open:hidden">show</span>
                    <span className="hidden font-mono text-xs group-open:inline">hide</span>
                  </summary>
                  <pre className="max-h-56 overflow-auto border-t border-border px-3 py-2.5 font-mono text-xs leading-relaxed text-foreground">
                    {JSON.stringify(activeTool.inputSchema, null, 2)}
                  </pre>
                </details>
              ) : null}

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-foreground">Arguments</span>
                  <Tabs
                    value={inputMode}
                    onValueChange={switchMode}
                    items={[
                      { value: "form", label: "Form" },
                      { value: "json", label: "JSON" },
                    ]}
                  />
                </div>
                {inputMode === "form" ? (
                  <SchemaFields
                    fields={fields}
                    values={fieldValues}
                    errors={fieldErrors}
                    onChange={(name, value) => {
                      setFieldValues((current) => ({ ...current, [name]: value }));
                      setFieldErrors((current) => {
                        if (!(name in current)) {
                          return current;
                        }

                        const next = { ...current };

                        delete next[name];

                        return next;
                      });
                    }}
                  />
                ) : null}
                {inputMode === "form" && Object.keys(extraArgs).length > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Also sending keys not in the schema:{" "}
                    <code className="font-mono text-foreground">
                      {Object.keys(extraArgs).join(", ")}
                    </code>
                  </p>
                ) : null}
                {inputMode === "json" ? (
                  <Textarea
                    aria-label="Arguments as JSON"
                    rows={9}
                    spellCheck={false}
                    value={argsJson}
                    onChange={(event) => setArgsJson(event.target.value)}
                    className="font-mono text-xs"
                  />
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-4 rounded-md border border-border px-3 py-2">
                <span className="text-xs text-muted-foreground">Bypass Redis cache</span>
                <Switch
                  aria-label="Bypass Redis cache"
                  checked={bypassCache}
                  onCheckedChange={setBypassCache}
                />
              </div>

              {errorMsg ? <Notice>{errorMsg}</Notice> : null}

              <Button
                type="submit"
                disabled={executeMutation.isPending || tools.length === 0}
                className="w-full"
              >
                <IconPlayerPlay size={14} stroke={2} />
                {executeMutation.isPending ? "Running..." : "Run tool"}
              </Button>
            </Form>
          </CardContent>
        </Card>

        <Card className="flex min-h-80 flex-col">
          <CardHeader>
            <CardTitle>Response</CardTitle>
            {output ? (
              <div className="flex items-center gap-1.5">
                {output.result.isError ? (
                  <Badge variant="destructive" dot>
                    error
                  </Badge>
                ) : (
                  <Badge variant="success" dot>
                    ok
                  </Badge>
                )}
                <Badge variant={cacheStatusBadgeVariant(output.cacheStatus)}>
                  {output.cacheStatus}
                </Badge>
                <Badge variant="muted" className="tabular-nums">
                  {output.durationMs}ms
                </Badge>
                <CopyButton value={responseText} />
              </div>
            ) : null}
          </CardHeader>
          <div className="flex-1 overflow-auto">
            {output ? (
              <pre className="p-4 font-mono text-xs leading-relaxed text-foreground">
                {responseText}
              </pre>
            ) : (
              <div className="flex h-full min-h-60 items-center justify-center p-6 text-center text-xs text-muted-foreground">
                {executeMutation.isPending
                  ? "Waiting for the tool..."
                  : "Run a tool to see its MCP payload, cache status and latency."}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
