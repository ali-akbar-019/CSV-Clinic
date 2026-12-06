import { NavLink } from "react-router-dom";
import { Home, Table2, BarChart3, Wrench, History, FileDown, type LucideIcon } from "lucide-react";
import { useWorkspace } from "../state/workspace";
import styles from "./Sidebar.module.css";

interface Item {
  to: string;
  label: string;
  icon: LucideIcon;
  needsDataset: boolean;
}

const items: Item[] = [
  { to: "/", label: "Home", icon: Home, needsDataset: false },
  { to: "/workspace", label: "Workspace", icon: Table2, needsDataset: true },
  { to: "/profile", label: "Data Profile", icon: BarChart3, needsDataset: true },
  { to: "/studio", label: "Cleaning Studio", icon: Wrench, needsDataset: true },
  { to: "/history", label: "History", icon: History, needsDataset: true },
  { to: "/export", label: "Export", icon: FileDown, needsDataset: true },
];

export function Sidebar() {
  const { dataset, current } = useWorkspace();

  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>CSV Clinic</div>
      <nav aria-label="Main">
        <ul className={styles.list}>
          {items.map(({ to, label, icon: Icon, needsDataset }) => {
            const disabled = needsDataset && !dataset;
            return (
              <li key={to}>
                {disabled ? (
                  <button
                    type="button"
                    className={`${styles.item} ${styles.disabled}`}
                    aria-disabled="true"
                    title="Import a CSV or open the demo first"
                    onClick={(e) => e.preventDefault()}
                  >
                    <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                    {label}
                  </button>
                ) : (
                  <NavLink
                    to={to}
                    end={to === "/"}
                    className={({ isActive }) => `${styles.item} ${isActive ? styles.active : ""}`}
                  >
                    <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                    {label}
                  </NavLink>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <div className={styles.footer}>
        {dataset && (
          <div className={styles.current}>
            <span className={styles.currentName}>{dataset.name}</span>
            <span className={styles.helper}>
              {(current ?? dataset.original).rows.length.toLocaleString()} rows, {(current ?? dataset.original).columns.length} columns
            </span>
          </div>
        )}
        <span className={styles.helper}>Version 0.1.0, by Ali Akbar</span>
      </div>
    </aside>
  );
}
