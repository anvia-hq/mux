import { Button } from "@mux/ui/button";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Input } from "@mux/ui/input";
import { Select } from "@mux/ui/select";
import { Sheet } from "@mux/ui/sheet";
import { Tabs } from "@mux/ui/tabs";
import { Textarea } from "@mux/ui/textarea";
import { notify } from "@mux/ui/toast";
import { IconCode, IconPlugConnected, IconUpload } from "@tabler/icons-react";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/errors";
import { parseJsonObject, parseKeyValueLines } from "@/lib/format";
import { useSecrets } from "@/modules/secrets/hooks/use-secrets";
import { Notice } from "@/modules/shell/components/notice";
import { useSources } from "../hooks/use-sources";
import { mergeSecretDraft, planSecrets, type SecretDraft } from "../secret-drafts";
import { SecretFields } from "./secret-fields";

export type AddSourceTab = "mcp" | "local" | "upload";

const hasEntries = (value: Record<string, string>): boolean => Object.keys(value).length > 0;

const readManifestSecretNames = (manifestJson: string): string[] => {
  try {
    const parsed: unknown = JSON.parse(manifestJson);

    if (typeof parsed !== "object" || parsed === null || !("secrets" in parsed)) {
      return [];
    }

    const { secrets } = parsed;

    if (!Array.isArray(secrets)) {
      return [];
    }

    return secrets.flatMap((name) => (typeof name === "string" && name.length > 0 ? [name] : []));
  } catch {
    return [];
  }
};

const DEFAULT_MANIFEST_JSON = JSON.stringify(
  {
    name: "custom-plugin",
    version: "1.0.0",
    description: "Custom code plugin",
    entry: "./index.ts",
    secrets: [],
    timeoutMs: 5000,
    tools: [
      {
        name: "hello",
        description: "Return a greeting message",
        handler: "sayHello",
        readOnly: true,
        inputSchema: {
          type: "object",
          required: ["name"],
          properties: { name: { type: "string" } },
        },
        cache: { mode: "ttl", ttlSeconds: 60 },
      },
    ],
  },
  null,
  2,
);

const DEFAULT_PLUGIN_CODE =
  "export const sayHello = ({ name }: { name: string }) => ({\n  message: `Hello, ${name}!`,\n});\n";

const TAB_ITEMS = [
  {
    value: "mcp" as const,
    label: (
      <>
        <IconPlugConnected size={14} stroke={1.75} />
        Remote MCP
      </>
    ),
  },
  {
    value: "local" as const,
    label: (
      <>
        <IconCode size={14} stroke={1.75} />
        Local plugin
      </>
    ),
  },
  {
    value: "upload" as const,
    label: (
      <>
        <IconUpload size={14} stroke={1.75} />
        Upload bundle
      </>
    ),
  },
];

interface AddSourceSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: AddSourceTab;
  onTabChange: (tab: AddSourceTab) => void;
  localDir: string;
  onLocalDirChange: (dir: string) => void;
  registeredLocalDirs: ReadonlySet<string>;
}

export function AddSourceSheet({
  open,
  onOpenChange,
  tab,
  onTabChange,
  localDir,
  onLocalDirChange,
  registeredLocalDirs,
}: AddSourceSheetProps) {
  const { localPlugins, registerMcp, registerLocalPlugin, uploadPlugin } = useSources(true);
  const {
    secrets: sharedSecrets,
    isReady: sharedSecretsReady,
    error: sharedSecretsError,
    setSecret: setSharedSecret,
  } = useSecrets(true);
  const sharedNames = new Set(sharedSecrets.map((secret) => secret.name));

  const [formError, setFormError] = useState<string | null>(null);
  const [mcpSlug, setMcpSlug] = useState("");
  const [mcpName, setMcpName] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpHeaders, setMcpHeaders] = useState("");

  const [localSecretValues, setLocalSecretValues] = useState<Record<string, SecretDraft>>({});
  const firstUnregistered = localPlugins.find(
    (plugin) => !registeredLocalDirs.has(plugin.directoryName),
  );
  const activeLocalDir =
    localDir || firstUnregistered?.directoryName || localPlugins[0]?.directoryName || "";

  useEffect(() => {
    setLocalSecretValues({});
  }, [activeLocalDir]);
  const activeLocalPlugin = localPlugins.find((plugin) => plugin.directoryName === activeLocalDir);
  const requiredLocalSecrets = activeLocalPlugin?.requiredSecrets ?? [];

  const [uploadManifest, setUploadManifest] = useState(DEFAULT_MANIFEST_JSON);
  const [uploadEntryPath, setUploadEntryPath] = useState("index.ts");
  const [uploadCode, setUploadCode] = useState(DEFAULT_PLUGIN_CODE);
  const [uploadSecretValues, setUploadSecretValues] = useState<Record<string, SecretDraft>>({});
  const requiredUploadSecrets = readManifestSecretNames(uploadManifest);

  const resetDrafts = () => {
    setFormError(null);
    setLocalSecretValues({});
    setUploadSecretValues({});
  };

  const close = () => {
    resetDrafts();
    onOpenChange(false);
  };

  const saveSharedSecrets = async (values: Record<string, string>): Promise<string | null> => {
    const failed: string[] = [];

    for (const [name, value] of Object.entries(values)) {
      try {
        await setSharedSecret.mutateAsync({ name, value });
      } catch {
        failed.push(name);
      }
    }

    if (failed.length === 0) {
      return null;
    }

    return `Could not save shared secret ${failed.join(", ")}. Add it on the Secrets page so the plugin can run.`;
  };

  const handleRegisterMcp = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    try {
      const headers = mcpHeaders.trim().length > 0 ? parseKeyValueLines(mcpHeaders) : undefined;
      const result = await registerMcp.mutateAsync({
        slug: mcpSlug.trim(),
        name: mcpName.trim(),
        url: mcpUrl.trim(),
        headers,
      });

      setMcpSlug("");
      setMcpName("");
      setMcpUrl("");
      setMcpHeaders("");
      close();

      if (result.syncError) {
        notify("warning", "Server saved, first sync failed", result.syncError);
      } else {
        notify(
          "success",
          `${result.source.name} connected`,
          `Synced ${result.syncedToolsCount} tools.`,
        );
      }
    } catch (error) {
      setFormError(errorMessage(error, "Failed to register MCP server."));
    }
  };

  const handleRegisterLocal = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    try {
      if (activeLocalDir.length === 0) {
        throw new Error("Select a local plugin directory.");
      }

      const plan = planSecrets(requiredLocalSecrets, sharedNames, localSecretValues);
      const secrets = hasEntries(plan.own) ? plan.own : undefined;

      await registerLocalPlugin.mutateAsync({ directoryName: activeLocalDir, secrets });

      const warning = await saveSharedSecrets(plan.shared);

      setLocalSecretValues({});
      close();

      if (warning) {
        notify("warning", `Plugin '${activeLocalDir}' registered`, warning);
      } else {
        notify("success", `Plugin '${activeLocalDir}' registered`);
      }
    } catch (error) {
      setFormError(errorMessage(error, "Failed to register local plugin."));
    }
  };

  const handleUploadPlugin = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    try {
      const manifest = parseJsonObject(uploadManifest, "manifest.json");
      const plan = planSecrets(requiredUploadSecrets, sharedNames, uploadSecretValues);
      const secrets = hasEntries(plan.own) ? plan.own : undefined;

      await uploadPlugin.mutateAsync({
        manifest,
        files: [{ path: uploadEntryPath.trim(), content: uploadCode }],
        secrets,
      });

      const warning = await saveSharedSecrets(plan.shared);

      setUploadSecretValues({});
      close();

      if (warning) {
        notify("warning", "Plugin uploaded", warning);
      } else {
        notify("success", "Plugin uploaded", "Tools synced and ready to attach.");
      }
    } catch (error) {
      setFormError(errorMessage(error, "Failed to upload plugin bundle."));
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setFormError(null);
        } else {
          resetDrafts();
        }

        onOpenChange(next);
      }}
      size={tab === "upload" ? "lg" : "md"}
      title="Add a tool source"
      description="Tools from every source land in one catalog you can attach to endpoints."
    >
      <div className="space-y-5">
        <Tabs
          value={tab}
          onValueChange={(next) => {
            setFormError(null);
            onTabChange(next);
          }}
          items={TAB_ITEMS}
        />

        {sharedSecretsError && tab !== "mcp" ? (
          <Notice>
            Shared secrets failed to load, so plugin registration is off:{" "}
            {errorMessage(sharedSecretsError, "Unknown error")}
          </Notice>
        ) : null}

        {formError ? <Notice>{formError}</Notice> : null}

        {tab === "mcp" ? (
          <Form onSubmit={handleRegisterMcp} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Slug" hint="Prefix for its tools, e.g. github">
                <Input
                  required
                  value={mcpSlug}
                  onChange={(event) => setMcpSlug(event.target.value)}
                  placeholder="github"
                  className="font-mono"
                />
              </Field>
              <Field label="Display name">
                <Input
                  required
                  value={mcpName}
                  onChange={(event) => setMcpName(event.target.value)}
                  placeholder="GitHub"
                />
              </Field>
            </div>
            <Field label="Streamable HTTP URL">
              <Input
                required
                type="url"
                value={mcpUrl}
                onChange={(event) => setMcpUrl(event.target.value)}
                placeholder="https://mcp.example.com/mcp"
                className="font-mono"
              />
            </Field>
            <Field
              label="Auth headers"
              hint="Optional. One per line, encrypted at rest. Authorization: Bearer ..."
            >
              <Textarea
                rows={3}
                value={mcpHeaders}
                onChange={(event) => setMcpHeaders(event.target.value)}
                placeholder="Authorization: Bearer sk_..."
                className="font-mono text-xs"
              />
            </Field>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={registerMcp.isPending}>
                {registerMcp.isPending ? "Connecting..." : "Connect and sync"}
              </Button>
            </div>
          </Form>
        ) : null}

        {tab === "local" ? (
          <Form onSubmit={handleRegisterLocal} className="space-y-4">
            <Field label="Plugin directory" hint="Discovered in the workspace plugins/ directory">
              <Select
                value={activeLocalDir}
                onChange={(event) => {
                  onLocalDirChange(event.target.value);
                  setLocalSecretValues({});
                }}
              >
                {localPlugins.length === 0 ? (
                  <option value="">No plugins found in plugins/</option>
                ) : (
                  localPlugins.map((plugin) => (
                    <option key={plugin.directoryName} value={plugin.directoryName}>
                      {plugin.directoryName} · v{plugin.version} · {plugin.toolCount} tools
                      {registeredLocalDirs.has(plugin.directoryName) ? " · registered" : ""}
                    </option>
                  ))
                )}
              </Select>
            </Field>
            {activeLocalPlugin?.description ? (
              <p className="text-xs text-muted-foreground">{activeLocalPlugin.description}</p>
            ) : null}
            <SecretFields
              names={requiredLocalSecrets}
              sharedNames={sharedNames}
              drafts={localSecretValues}
              onChange={(name, patch) =>
                setLocalSecretValues((current) => mergeSecretDraft(current, name, patch))
              }
            />
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  registerLocalPlugin.isPending || localPlugins.length === 0 || !sharedSecretsReady
                }
              >
                {registerLocalPlugin.isPending ? "Registering..." : "Register plugin"}
              </Button>
            </div>
          </Form>
        ) : null}

        {tab === "upload" ? (
          <Form onSubmit={handleUploadPlugin} className="space-y-4">
            <Field label="manifest.json">
              <Textarea
                rows={14}
                spellCheck={false}
                value={uploadManifest}
                onChange={(event) => setUploadManifest(event.target.value)}
                className="font-mono text-xs"
              />
            </Field>
            <Field label="Entry file path">
              <Input
                value={uploadEntryPath}
                onChange={(event) => setUploadEntryPath(event.target.value)}
                className="font-mono"
              />
            </Field>
            <Field
              label="Handler code"
              hint="TypeScript or JavaScript, runs in an isolated Bun subprocess"
            >
              <Textarea
                rows={8}
                spellCheck={false}
                value={uploadCode}
                onChange={(event) => setUploadCode(event.target.value)}
                className="font-mono text-xs"
              />
            </Field>
            <SecretFields
              names={requiredUploadSecrets}
              sharedNames={sharedNames}
              drafts={uploadSecretValues}
              onChange={(name, patch) =>
                setUploadSecretValues((current) => mergeSecretDraft(current, name, patch))
              }
            />
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={uploadPlugin.isPending || !sharedSecretsReady}>
                {uploadPlugin.isPending ? "Uploading..." : "Upload and activate"}
              </Button>
            </div>
          </Form>
        ) : null}
      </div>
    </Sheet>
  );
}
