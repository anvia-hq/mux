import { Button } from "@mux/ui/button";
import { Field } from "@mux/ui/field";
import { Form } from "@mux/ui/form";
import { Input } from "@mux/ui/input";
import { useState, type FormEvent } from "react";
import { AlphaxMark } from "@/modules/shell/components/alphax-mark";
import { Notice } from "@/modules/shell/components/notice";
import { ThemeToggle } from "@/modules/shell/components/theme-toggle";
import { useSession } from "../hooks/use-session";

export function AuthScreen() {
  const { signIn, signUp, devLogin } = useSession();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const activeMutation = mode === "sign-in" ? signIn : signUp;
  let submitLabel = mode === "sign-in" ? "Sign in" : "Create account";

  if (activeMutation.isPending) {
    submitLabel = "Working...";
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);

    try {
      if (mode === "sign-in") {
        await signIn.mutateAsync({ email, password });
      } else {
        await signUp.mutateAsync({ name, email, password });
      }
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : "Authentication failed.");
    }
  };

  const isSignIn = mode === "sign-in";

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-sidebar p-10 lg:flex">
        <div className="relative flex items-center gap-2.5">
          <AlphaxMark size={26} />
          <span className="font-mono text-sm font-semibold tracking-tight">alphax</span>
        </div>
        <div className="relative max-w-md space-y-6">
          <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground">
            One MCP endpoint for every tool your agents use.
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            alphax merges remote MCP servers and sandboxed code plugins into one catalog, caches
            results in Redis, and serves scoped endpoints behind revocable API keys.
          </p>
          <pre className="rounded-lg border border-border bg-background/80 p-4 font-mono text-xs leading-relaxed text-muted-foreground backdrop-blur">
            <span className="text-primary">POST</span> /mcp/support-agent{"\n"}
            <span className="text-foreground">tools/call</span> github.list_issues{"\n"}
            <span className="text-success">cache: hit</span> · 4ms
          </pre>
        </div>
        <p className="relative font-mono text-xs text-muted-foreground">
          Streamable HTTP · AES-256-GCM secrets · RBAC
        </p>
      </aside>

      <main className="relative flex items-center justify-center px-6 py-12">
        <ThemeToggle className="absolute top-5 right-5" />
        <div className="w-full max-w-sm space-y-7">
          <div className="space-y-2">
            <div className="mb-5 lg:hidden">
              <AlphaxMark size={28} />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              {isSignIn ? "Sign in to your workspace" : "Create your account"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isSignIn
                ? "Manage sources, endpoints and API keys."
                : "The first account in a workspace becomes its admin."}
            </p>
          </div>

          <Form onSubmit={handleSubmit} className="space-y-4">
            {isSignIn ? null : (
              <Field label="Name">
                <Input
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ada Lovelace"
                />
              </Field>
            )}

            <Field label="Email">
              <Input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@company.com"
              />
            </Field>

            <Field label="Password" hint={isSignIn ? undefined : "At least 8 characters"}>
              <Input
                type="password"
                required
                minLength={8}
                autoComplete={isSignIn ? "current-password" : "new-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </Field>

            {localError ? <Notice>{localError}</Notice> : null}

            <Button type="submit" disabled={activeMutation.isPending} className="h-9 w-full">
              {submitLabel}
            </Button>
          </Form>

          {import.meta.env.DEV ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
                <span className="h-px flex-1 bg-border" />
                dev only
                <span className="h-px flex-1 bg-border" />
              </div>
              <Button
                type="button"
                variant="secondary"
                disabled={devLogin.isPending}
                className="h-9 w-full"
                onClick={() => {
                  setLocalError(null);
                  devLogin.mutate(undefined, {
                    onError: (error) => setLocalError(error.message),
                  });
                }}
              >
                {devLogin.isPending ? "Working..." : "Sign in as dev user"}
              </Button>
            </div>
          ) : null}

          <p className="text-center text-xs text-muted-foreground">
            {isSignIn ? "New to this workspace?" : "Already have an account?"}{" "}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-auto px-1 py-0.5 text-xs text-foreground underline decoration-muted-foreground/40 underline-offset-4 hover:bg-transparent hover:text-foreground hover:decoration-foreground"
              onClick={() => {
                setLocalError(null);
                setMode(isSignIn ? "sign-up" : "sign-in");
              }}
            >
              {isSignIn ? "Create an account" : "Sign in"}
            </Button>
          </p>
        </div>
      </main>
    </div>
  );
}
