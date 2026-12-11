
"use client";

import {
  useEffect,
  useId,
  useRef,
  type MouseEvent,
  type ReactNode,
} from "react";

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
}

const sizeStyles = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
};

export default function ModalDialog({
  open,
  onClose,
  title,
  description,
  children,
  size = "md",
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const generatedId = useId();

  const titleId = `modal-title-${generatedId}`;
  const descriptionId = `modal-description-${generatedId}`;

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleClose() {
    if (open) {
      onClose();
    }
  }

  function handleBackdropClick(
    event: MouseEvent<HTMLDialogElement>
  ) {
    if (event.target === dialogRef.current) {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={handleClose}
      onClick={handleBackdropClick}
      className={`m-auto w-[calc(100%-2rem)] ${sizeStyles[size]} rounded-2xl border border-[#E5E0D8] bg-white p-0 text-[#1C1917] shadow-2xl backdrop:bg-black/40`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#E5E0D8] p-5 md:p-6">
        <div>
          <h2
            id={titleId}
            className="text-lg font-bold"
          >
            {title}
          </h2>

          {description && (
            <p
              id={descriptionId}
              className="mt-1 text-sm leading-6 text-[#57534E]"
            >
              {description}
            </p>
          )}
        </div>

        <button
          type="button"
          aria-label="Tutup dialog"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg text-[#57534E] hover:bg-[#F3EFE8]"
        >
          ×
        </button>
      </div>

      <div className="max-h-[70vh] overflow-y-auto p-5 md:p-6">
        {children}
      </div>
    </dialog>
  );
}
