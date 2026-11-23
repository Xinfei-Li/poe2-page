import { Dialog, DialogClose, DialogContent, DialogTitle } from '@poe2-page/ui/dialog';
import { useState, type ReactNode } from 'react';
import { NavigationIcon } from './NavigationIcon';

export function NavigationDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  // Callers mount this wrapper without a DialogTrigger. Capture the opener before
  // the Radix portal moves focus, then restore it when the wrapper unmounts.
  const [returnFocusElement] = useState(() =>
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="navigation-dialog"
        overlayClassName="navigation-dialog-overlay"
        showCloseButton={false}
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocusElement?.isConnected) returnFocusElement.focus();
        }}
      >
        <header>
          <DialogTitle>{title}</DialogTitle>
          <DialogClose asChild>
            <button className="icon-button" aria-label="关闭弹窗">
              <NavigationIcon name="close" />
            </button>
          </DialogClose>
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}
