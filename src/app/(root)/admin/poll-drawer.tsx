"use client";

import { FileText } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import styles from "./poll-table.module.css";

export function PollDetailsButton({
  label,
  panel,
  onClick,
}: {
  label: string;
  panel: string;
  onClick: () => void;
}) {
  return (
    <button
      className="admin-secondary"
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      aria-controls={panel}
      onClick={onClick}
    >
      <FileText className={styles.detailsIcon} size={16} aria-hidden="true" />
      <span className={styles.detailsText}>Dettagli</span>
    </button>
  );
}

export function PollDrawer({
  id,
  titleId,
  open,
  onClose,
  className,
  children,
}: {
  id: string;
  titleId: string;
  open: boolean;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    if (!open && element?.open) element.close();
  }, [open]);

  return (
    <dialog
      className={className ? `${styles.drawer} ${className}` : styles.drawer}
      id={id}
      aria-labelledby={titleId}
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      {children}
    </dialog>
  );
}
