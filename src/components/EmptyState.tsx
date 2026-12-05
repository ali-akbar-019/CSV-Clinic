import type { ReactNode } from "react";
import styles from "./EmptyState.module.css";

interface Props {
  title: string;
  message: string;
  action?: ReactNode;
}

export function EmptyState({ title, message, action }: Props) {
  return (
    <div className={styles.box} role="status">
      <h2>{title}</h2>
      <p>{message}</p>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
