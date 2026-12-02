import { Badge } from "@mux/ui/badge";
import { Button } from "@mux/ui/button";
import { Card } from "@mux/ui/card";
import { ConfirmDialog } from "@mux/ui/confirm-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@mux/ui/table";
import { notify } from "@mux/ui/toast";
import { useState } from "react";
import { errorMessage } from "@/lib/errors";
import { useSession } from "@/modules/auth/hooks/use-session";
import { Notice } from "@/modules/shell/components/notice";
import { PageHeader } from "@/modules/shell/components/page-header";
import { useUsers } from "../hooks/use-users";

interface PendingRoleChange {
  id: string;
  name: string;
  role: "admin" | "member";
}

export function UsersPanel() {
  const { users, isLoading, error: queryError, updateRole } = useUsers();
  const { user: currentUser } = useSession();
  const [pending, setPending] = useState<PendingRoleChange | null>(null);

  const adminCount = users.filter((user) => user.role === "admin").length;

  const handleConfirm = async () => {
    if (!pending) {
      return;
    }

    const target = pending;

    try {
      await updateRole.mutateAsync({ id: target.id, role: target.role });
      setPending(null);
      notify(
        "success",
        `${target.name} is now ${target.role === "admin" ? "an admin" : "a member"}`,
      );
    } catch (error) {
      notify("error", "Could not change role", errorMessage(error, "Unknown error"));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description={`${users.length} people in this workspace, ${adminCount} with admin access. Admins manage sources, secrets and other users.`}
      />

      {queryError ? (
        <Notice>Failed to load users: {errorMessage(queryError, "Unknown error")}</Notice>
      ) : null}

      {isLoading ? (
        <div className="h-40 animate-pulse rounded-lg border border-border bg-card" />
      ) : null}

      {!isLoading && !queryError ? (
        <Card className="overflow-hidden">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Email</TableHeaderCell>
                <TableHeaderCell>Role</TableHeaderCell>
                <TableHeaderCell>
                  <span className="sr-only">Actions</span>
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {users.map((user) => {
                const isSelf = user.id === currentUser?.id;
                const nextRole = user.role === "admin" ? "member" : "admin";

                return (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium text-foreground">
                      {user.name}
                      {isSelf ? (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">you</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{user.email}</TableCell>
                    <TableCell>
                      <Badge variant={user.role === "admin" ? "default" : "muted"}>
                        {user.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={updateRole.isPending}
                        onClick={() => setPending({ id: user.id, name: user.name, role: nextRole })}
                      >
                        {nextRole === "admin" ? "Make admin" : "Make member"}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPending(null);
          }
        }}
        tone={pending?.role === "admin" ? "primary" : "destructive"}
        title={
          pending?.role === "admin"
            ? `Make ${pending.name} an admin?`
            : `Remove admin from ${pending?.name ?? ""}?`
        }
        description={
          pending?.role === "admin"
            ? "Admins can add sources, read secret usage, run tools and change other users' roles."
            : "They keep access to endpoints and their own API keys, but can no longer change workspace settings. The last admin cannot be demoted."
        }
        confirmLabel={pending?.role === "admin" ? "Make admin" : "Make member"}
        pending={updateRole.isPending}
        onConfirm={() => void handleConfirm()}
      />
    </div>
  );
}
