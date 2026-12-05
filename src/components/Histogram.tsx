import type { Histogram as H } from "../engine/profile";
import styles from "./Histogram.module.css";

export function Histogram({ data }: { data: H }) {
  const peak = Math.max(...data.counts);
  const total = data.counts.reduce((s, n) => s + n, 0);
  return (
    <figure className={styles.fig}>
      <div
        className={styles.bars}
        role="img"
        aria-label={`Distribution of ${total} values from ${data.low} to ${data.high}. The tallest bucket holds ${peak} values.`}
      >
        {data.counts.map((n, i) => (
          <div key={i} className={styles.slot} title={`${n.toLocaleString()} values`}>
            <div className={styles.bar} style={{ height: `${peak === 0 ? 0 : Math.max(2, (n / peak) * 100)}%` }} />
          </div>
        ))}
      </div>
      <figcaption className={styles.axis}>
        <span>{data.low}</span>
        <span>{data.high}</span>
      </figcaption>
    </figure>
  );
}
