import { Button } from "@mux/ui/button";
import { Toaster } from "@mux/ui/toast";
import type { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { errorMessage } from "@/lib/errors";
import { AuthScreen } from "@/modules/auth/components/auth-screen";
import { useSession } from "@/modules/auth/hooks/use-session";
import { AppShell } from "@/modules/shell/components/app-shell";
import { AlphaxMark } from "@/modules/shell/components/alphax-mark";

function RootContent() {
  const { user, isLoading, error, refetch, signOut } = useSession();

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <span className="animate-pulse">
            <AlphaxMark />
          </span>
          Loading workspace...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <AlphaxMark size={32} />
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">Can't reach the alphax API</p>
          <p className="max-w-sm font-mono text-xs text-muted-foreground">
            {errorMessage(error, "Unknown error")}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => void refetch()}>
          Retry connection
        </Button>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <AppShell
      user={user}
      isSigningOut={signOut.isPending}
      onSignOut={() => {
        void signOut.mutateAsync().catch(() => {});
      }}
    >
      <Outlet />
    </AppShell>
  );
}

function RootLayout() {
  return (
    <>
      <RootContent />
      <Toaster />
    </>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootLayout,
});
