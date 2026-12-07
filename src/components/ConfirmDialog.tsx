import { useEffect, useRef, type ReactNode } from "react";
import styles from "./ConfirmDialog.module.css";

interface Props {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, children, confirmLabel, destructive, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <h2 id="confirm-title">{title}</h2>
      <div className={styles.body}>{children}</div>
      <div className={styles.actions}>
        <button type="button" className="btn" autoFocus onClick={onCancel}>Cancel</button>
        <button type="button" data-tour="confirm" className={`btn ${destructive ? styles.danger : "primary"}`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
