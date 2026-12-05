import type { ReactNode } from "react";
import styles from "./PageShell.module.css";

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function PageShell({ title, subtitle, children }: Props) {
  return (
    <section className={styles.page} aria-labelledby="page-title">
      <header className={styles.header}>
        <h1 id="page-title">{title}</h1>
        <p>{subtitle}</p>
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
