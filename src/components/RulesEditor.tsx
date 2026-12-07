import { useState } from "react";
import { Trash2 } from "lucide-react";
import { newEntryId } from "../engine/history";
import { describeRule, type ColumnRule, type RuleResult, type RuleType } from "../engine/validation";
import styles from "./RulesEditor.module.css";

const TYPES: { value: RuleType; label: string }[] = [
  { value: "not_empty", label: "Must not be empty" },
  { value: "unique", label: "Must be unique" },
  { value: "number_range", label: "Must be a number in a range" },
  { value: "matches", label: "Must match a pattern" },
  { value: "one_of", label: "Must be one of these values" },
  { value: "max_length", label: "Must be at most this long" },
];

interface Props {
  columns: string[];
  rules: ColumnRule[];
  results: Map<string, RuleResult> | null;
  onChange: (rules: ColumnRule[]) => void;
}

export function RulesEditor({ columns, rules, results, onChange }: Props) {
  const [column, setColumn] = useState(columns[0] ?? "");
  const [type, setType] = useState<RuleType>("not_empty");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const name = columns.includes(column) ? column : columns[0];
    const rule: ColumnRule = { id: newEntryId(), column: name, type };
    if (type === "number_range") {
      const min = a.trim() === "" ? undefined : Number(a);
      const max = b.trim() === "" ? undefined : Number(b);
      if ((min === undefined && max === undefined) || Number.isNaN(min) || Number.isNaN(max)) {
        return setError("Enter a minimum, a maximum, or both as numbers.");
      }
      if (min !== undefined && max !== undefined && min > max) return setError("The minimum cannot be larger than the maximum.");
      rule.min = min;
      rule.max = max;
    } else if (type === "matches") {
      if (a === "") return setError("Enter a pattern.");
      try {
        new RegExp(a);
      } catch {
        return setError("That is not a valid regular expression.");
      }
      rule.pattern = a;
    } else if (type === "one_of") {
      const values = a.split(",").map((v) => v.trim()).filter(Boolean);
      if (values.length === 0) return setError("Enter at least one allowed value, separated by commas.");
      rule.values = values;
    } else if (type === "max_length") {
      const n = Number(a);
      if (!Number.isInteger(n) || n < 1) return setError("Enter a whole number of 1 or more.");
      rule.length = n;
    }
    setError(null);
    onChange([...rules, rule]);
    setA("");
    setB("");
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.form}>
        <label>
          <span>Column</span>
          <select data-tour="rule-column" value={column} onChange={(e) => setColumn(e.target.value)}>
            {columns.map((c, i) => <option key={i} value={c}>{c}</option>)}
          </select>
        </label>
        <label>
          <span>Rule</span>
          <select data-tour="rule-type" value={type} onChange={(e) => { setType(e.target.value as RuleType); setError(null); }}>
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        {type === "number_range" && (
          <>
            <label><span>Minimum</span><input data-tour="rule-min" value={a} onChange={(e) => setA(e.target.value)} inputMode="decimal" /></label>
            <label><span>Maximum</span><input data-tour="rule-max" value={b} onChange={(e) => setB(e.target.value)} inputMode="decimal" /></label>
          </>
        )}
        {type === "matches" && (
          <label><span>Pattern</span><input value={a} onChange={(e) => setA(e.target.value)} placeholder="For example ^[A-Z]{2}[0-9]+$" /></label>
        )}
        {type === "one_of" && (
          <label><span>Allowed values</span><input value={a} onChange={(e) => setA(e.target.value)} placeholder="open, closed, pending" /></label>
        )}
        {type === "max_length" && (
          <label><span>Characters</span><input value={a} onChange={(e) => setA(e.target.value)} inputMode="numeric" /></label>
        )}
        <button type="button" className="btn" data-tour="rule-add" onClick={add} disabled={columns.length === 0}>Add rule</button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}

      {rules.length === 0 ? (
        <p className={styles.muted} data-tour="rules-list">No column rules yet. Rules are checked on the cleaned data when you run validation.</p>
      ) : (
        <ul className={styles.list} data-tour="rules-list">
          {rules.map((r) => {
            const res = results?.get(r.id);
            return (
              <li key={r.id}>
                <div>
                  <span>{describeRule(r)}</span>
                  {res && (
                    <span className={res.error || res.violations > 0 ? styles.bad : styles.good}>
                      {res.error ? res.error
                        : res.violations === 0 ? `Passed, ${res.checked.toLocaleString()} values checked`
                        : `${res.violations.toLocaleString()} values break this rule, for example ${res.examples.join(", ")} in rows ${res.rows.map((x) => x + 1).join(", ")}`}
                    </span>
                  )}
                </div>
                <button type="button" className="btn" aria-label={`Remove rule: ${describeRule(r)}`} onClick={() => onChange(rules.filter((x) => x.id !== r.id))}>
                  <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" /> Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
