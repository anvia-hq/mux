import { Button } from "@mux/ui/button";
import { Menu } from "@mux/ui/menu";
import { Sheet } from "@mux/ui/sheet";
import {
  IconActivity,
  IconApi,
  IconKey,
  IconLayoutDashboard,
  IconLock,
  IconLogout,
  IconMenu2,
  IconMoon,
  IconPlayerPlay,
  IconPlugConnected,
  IconSelector,
  IconSun,
  IconTool,
  IconUsers,
} from "@tabler/icons-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import type { SessionUser } from "@/modules/auth/types";
import { useTheme } from "../hooks/use-theme";
import { AlphaxMark } from "./alphax-mark";
import { ThemeToggle } from "./theme-toggle";

interface AppShellProps {
  user: SessionUser;
  onSignOut: () => void;
  isSigningOut: boolean;
  children: ReactNode;
}

const NAV_GROUPS = [
  {
    label: null,
    items: [{ to: "/", label: "Overview", icon: IconLayoutDashboard, adminOnly: false }],
  },
  {
    label: "Build",
    items: [
      { to: "/sources", label: "Sources", icon: IconPlugConnected, adminOnly: false },
      { to: "/tools", label: "Tools & cache", icon: IconTool, adminOnly: false },
      { to: "/secrets", label: "Secrets", icon: IconLock, adminOnly: true },
    ],
  },
  {
    label: "Serve",
    items: [
      { to: "/endpoints", label: "Endpoints", icon: IconApi, adminOnly: false },
      { to: "/api-keys", label: "API keys", icon: IconKey, adminOnly: false },
    ],
  },
  {
    label: "Observe",
    items: [
      { to: "/playground", label: "Playground", icon: IconPlayerPlay, adminOnly: true },
      { to: "/logs", label: "Execution logs", icon: IconActivity, adminOnly: false },
    ],
  },
  {
    label: "Workspace",
    items: [{ to: "/users", label: "Users", icon: IconUsers, adminOnly: true }],
  },
] as const;

const initialsOf = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  const letters = parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase());

  return letters.join("") || "?";
};

function NavList({ isAdmin, onNavigate }: { isAdmin: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => {
        const visible = isAdmin ? group.items : group.items.filter((item) => !item.adminOnly);

        if (visible.length === 0) {
          return null;
        }

        return (
          <div key={group.label ?? "root"} className="flex flex-col gap-px">
            {group.label ? (
              <p className="mb-1 px-2 font-mono text-xs font-medium tracking-[0.08em] text-muted-foreground/70 uppercase">
                {group.label}
              </p>
            ) : null}
            {visible.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  activeOptions={{ exact: item.to === "/" }}
                  className="group relative flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground [&.active]:bg-accent [&.active]:font-medium [&.active]:text-foreground"
                >
                  <Icon
                    size={16}
                    stroke={1.6}
                    className="shrink-0 transition-colors group-[.active]:text-primary"
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

const FULL_BLEED_PATHS: ReadonlySet<string> = new Set(["/endpoints"]);

function CurrentPageLabel() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.to === pathname) {
        return <span className="text-sm font-medium text-foreground">{item.label}</span>;
      }
    }
  }

  return null;
}

export function AppShell({ user, onSignOut, isSigningOut, children }: AppShellProps) {
  const isAdmin = user.role === "admin";
  const { theme, toggleTheme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const ThemeIcon = theme === "dark" ? IconSun : IconMoon;

  const userMenu = (
    <Menu
      align="start"
      trigger={
        <Button
          variant="ghost"
          className="h-auto w-full justify-start gap-2.5 px-2 py-1.5 text-left"
          aria-label="Account menu"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-muted font-mono text-xs font-semibold text-foreground">
            {initialsOf(user.name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium text-foreground">{user.name}</span>
            <span className="block truncate font-mono text-xs text-muted-foreground">
              {user.role}
            </span>
          </span>
          <IconSelector size={14} stroke={1.75} className="shrink-0" />
        </Button>
      }
      items={[
        {
          key: "theme",
          label: theme === "dark" ? "Light theme" : "Dark theme",
          icon: <ThemeIcon size={14} stroke={1.75} />,
          onSelect: toggleTheme,
        },
        {
          key: "sign-out",
          label: isSigningOut ? "Signing out..." : "Sign out",
          icon: <IconLogout size={14} stroke={1.75} />,
          onSelect: onSignOut,
          disabled: isSigningOut,
        },
      ]}
    />
  );

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-border bg-sidebar lg:flex">
        <div className="flex h-12 items-center gap-2 px-4">
          <AlphaxMark />
          <span className="font-mono text-sm font-semibold tracking-tight">alphax</span>
          <ThemeToggle className="-mr-1.5 ml-auto" />
        </div>
        <div className="flex-1 overflow-y-auto px-2 pt-3 pb-4">
          <NavList isAdmin={isAdmin} />
        </div>
        <div className="border-t border-border p-2">{userMenu}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            className="size-9"
            aria-label="Open navigation"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(true)}
          >
            <IconMenu2 size={18} stroke={1.75} />
          </Button>
          <AlphaxMark />
          <CurrentPageLabel />
          <ThemeToggle className="ml-auto size-9" />
        </header>

        <main className="flex-1">
          {FULL_BLEED_PATHS.has(pathname) ? (
            children
          ) : (
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
              {children}
            </div>
          )}
        </main>
      </div>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen} title="alphax">
        <div className="flex h-full flex-col gap-6">
          <NavList isAdmin={isAdmin} onNavigate={() => setMobileNavOpen(false)} />
          <div className="mt-auto border-t border-border pt-3">{userMenu}</div>
        </div>
      </Sheet>
    </div>
  );
}
