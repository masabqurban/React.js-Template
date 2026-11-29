import { Loader2 } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import { useDeleteUser } from "../api/users.queries";
import type { User } from "../schemas/user.schema";

type DeleteUserDialogProps = {
  user: User | null;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
};

/** Destructive actions always ask first, and name exactly what will be deleted. */
export function DeleteUserDialog({
  user,
  onOpenChange,
  onDeleted,
}: DeleteUserDialogProps) {
  const deleteUser = useDeleteUser();

  return (
    <AlertDialog open={user !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent
        title="Delete user?"
        description={
          user ? (
            <>
              <span className="font-semibold text-foreground">{user.name}</span>{" "}
              will lose access immediately. This can&apos;t be undone.
            </>
          ) : null
        }
      >
        <div className="flex justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="secondary" disabled={deleteUser.isPending}>
              Cancel
            </Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button
              variant="destructive"
              disabled={deleteUser.isPending}
              onClick={(event) => {
                // Keep the dialog open while the mutation runs; onSuccess closes it.
                event.preventDefault();
                if (!user) return;
                deleteUser.mutate(user, {
                  onSuccess: () => {
                    onOpenChange(false);
                    onDeleted?.();
                  },
                });
              }}
            >
              {deleteUser.isPending ? (
                <Loader2 aria-hidden className="animate-spin" />
              ) : null}
              Delete user
            </Button>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
