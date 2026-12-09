import { useState, useCallback, useRef } from "react";
import { Modal } from "@heroui/react/modal";
import { Button } from "@heroui/react/button";
import { AlertTriangle, HelpCircle } from "lucide-react";

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "primary";
}

interface ConfirmState extends ConfirmOptions {
  open: boolean;
}

let openConfirm: ((opts: ConfirmOptions) => Promise<boolean>) | null = null;

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  if (!openConfirm) return Promise.resolve(window.confirm(opts.message));
  return openConfirm(opts);
}

export function ConfirmDialogHost() {
  const [state, setState] = useState<ConfirmState>({
    open: false,
    message: "",
  });
  const resolverRef = useRef<((v: boolean) => void) | null>(null);

  const open = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setState({ open: true, ...opts });
    });
  }, []);

  openConfirm = open;

  const handleClose = (result: boolean) => {
    setState((s) => ({ ...s, open: false }));
    resolverRef.current?.(result);
    resolverRef.current = null;
  };

  const isDanger = state.variant === "danger";

  return (
    <Modal isOpen={state.open} onOpenChange={(o) => !o && handleClose(false)}>
      <Modal.Backdrop>
        <Modal.Container placement="center" size="sm">
          <Modal.Dialog aria-label={state.title || "确认操作"}>
            <Modal.Body className="px-6 pt-6 pb-2">
              <div className="flex gap-4">
                <span
                  className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ${
                    isDanger
                      ? "bg-rose-500/10 text-rose-500"
                      : "bg-default-100 text-default-600 dark:bg-default-100/40"
                  }`}
                >
                  {isDanger ? (
                    <AlertTriangle className="h-5 w-5" strokeWidth={2} />
                  ) : (
                    <HelpCircle className="h-5 w-5" strokeWidth={2} />
                  )}
                </span>
                <div className="flex-1 pt-0.5">
                  <Modal.Heading className="text-base font-semibold text-foreground">
                    {state.title || "确认操作"}
                  </Modal.Heading>
                  <p className="mt-1.5 text-sm text-default-600">
                    {state.message}
                  </p>
                </div>
              </div>
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2 px-6 pb-6 pt-2">
              <Button
                size="sm"
                variant="outline"
                onPress={() => handleClose(false)}
              >
                {state.cancelText || "取消"}
              </Button>
              <Button
                size="sm"
                variant={isDanger ? "danger" : "primary"}
                onPress={() => handleClose(true)}
              >
                {state.confirmText || "确认"}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
