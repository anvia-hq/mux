import { Toast } from "@base-ui/react/toast";

export const toastManager = Toast.createToastManager();

type ToastTone = "success" | "warning" | "error" | "info";

const TONE_DOT: Record<ToastTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-destructive",
  info: "bg-primary",
};

const isTone = (value: string | undefined): value is ToastTone =>
  value === "success" || value === "warning" || value === "error" || value === "info";

export const notify = (tone: ToastTone, title: string, description?: string) => {
  toastManager.add({
    title,
    description,
    type: tone,
    timeout: tone === "error" || tone === "warning" ? 8000 : 4000,
    priority: tone === "error" ? "high" : "low",
  });
};

function ToastList() {
  const { toasts } = Toast.useToastManager();

  return toasts.map((toast) => {
    const tone = isTone(toast.type) ? toast.type : "info";

    return (
      <Toast.Root
        key={toast.id}
        toast={toast}
        swipeDirection="right"
        className="absolute right-0 bottom-0 w-full origin-bottom rounded-md border border-border bg-popover px-3.5 py-3 shadow-xl transition-all duration-200 ease-out [transform:translateY(calc(var(--toast-index)*-8px))_scale(calc(1-var(--toast-index)*0.04))] data-[ending-style]:opacity-0 data-[expanded]:[transform:translateY(calc(var(--toast-offset-y)*-1-var(--toast-index)*8px))] data-[limited]:opacity-0 data-[starting-style]:[transform:translateY(120%)]"
      >
        <Toast.Content className="flex items-start gap-2.5">
          <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${TONE_DOT[tone]}`} />
          <div className="min-w-0 flex-1">
            <Toast.Title className="text-sm font-medium text-foreground" />
            <Toast.Description className="mt-0.5 text-xs leading-relaxed text-muted-foreground" />
          </div>
          <Toast.Close
            aria-label="Dismiss notification"
            className="-mt-0.5 -mr-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
    );
  });
}

export function Toaster() {
  return (
    <Toast.Provider toastManager={toastManager} limit={4}>
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-4 z-[70] w-[calc(100%-2rem)] max-w-sm">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
