import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import styles from "./DataTable.module.css";

const ROW_H = 32;
const HEAD_H = 36;
const COL_W = 180;
const IDX_W = 72;
const OVERSCAN = 8;

export interface SortState {
  col: number;
  dir: "asc" | "desc";
}

interface Props {
  columns: string[];
  rows: string[][];
  /** Indexes into rows, in display order. Lets the view be filtered and sorted without copying. */
  order: number[];
  sort: SortState | null;
  onSort: (col: number) => void;
}

/** Renders only the rows that are visible, so large files stay fast. */
export function DataTable({ columns, rows, order, sort, onSort }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(600);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setHeight(el.clientHeight);
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const first = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
  const last = Math.min(order.length, Math.ceil((scrollTop + height) / ROW_H) + OVERSCAN);
  const width = IDX_W + columns.length * COL_W;
  const visible: number[] = [];
  for (let i = first; i < last; i++) visible.push(i);

  return (
    <div
      ref={ref}
      className={styles.scroll}
      role="grid"
      aria-rowcount={order.length + 1}
      aria-colcount={columns.length + 1}
      tabIndex={0}
      aria-label="Dataset rows"
      data-tour="table"
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div className={styles.head} style={{ width, height: HEAD_H }} role="row" aria-rowindex={1}>
        <div className={`${styles.cell} ${styles.idx}`} style={{ width: IDX_W }} role="columnheader">#</div>
        {columns.map((name, c) => {
          const active = sort?.col === c;
          return (
            <div
              key={c}
              className={styles.cell}
              style={{ width: COL_W }}
              role="columnheader"
              aria-colindex={c + 2}
              aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
            >
              <button type="button" className={styles.sortBtn} data-tour={`sort:${name}`} onClick={() => onSort(c)} title={`Sort by ${name}`}>
                <span className={styles.name}>{name}</span>
                {active && (sort.dir === "asc" ? <ArrowUp size={14} strokeWidth={1.5} /> : <ArrowDown size={14} strokeWidth={1.5} />)}
              </button>
            </div>
          );
        })}
      </div>
      <div style={{ height: order.length * ROW_H, width, position: "relative" }}>
        {visible.map((i) => {
          const rowIndex = order[i];
          const row = rows[rowIndex];
          return (
            <div
              key={rowIndex}
              className={styles.row}
              style={{ top: i * ROW_H, height: ROW_H, width }}
              role="row"
              aria-rowindex={i + 2}
            >
              <div className={`${styles.cell} ${styles.idx}`} style={{ width: IDX_W }} role="rowheader">
                {rowIndex + 1}
              </div>
              {row.map((value, c) => (
                <div key={c} className={styles.cell} style={{ width: COL_W }} role="gridcell" aria-colindex={c + 2} title={value}>
                  {value === "" ? <span className={styles.empty}>empty</span> : value}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
