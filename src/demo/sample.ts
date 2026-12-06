import { buildTable, parseRows } from "../engine/csv";
import { quoteField } from "../engine/exportCsv";
import type { Table } from "../engine/types";

export const SAMPLE_NAME = "Sample Customer Records";
export const SAMPLE_DESCRIPTION =
  "A fictional customer list with deliberate problems: missing and invalid emails, duplicate records, mixed city capitalization, extra spaces, mixed date formats and numbers stored as text.";

const FIRST = ["Ayesha", "Bilal", "Hina", "Omar", "Sara", "Zain", "Maria", "Hamza", "Noor", "Faisal", "Laiba", "Usman",
  "Mehwish", "Talha", "Iqra", "Danish", "Sana", "Kamran", "Rida", "Adeel"];
const LAST = ["Khan", "Ahmed", "Raza", "Malik", "Sheikh", "Butt", "Qureshi", "Siddiqui", "Chaudhry", "Hussain", "Javed", "Mirza"];
const CITIES = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Peshawar", "Multan"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const BAD_EMAILS = ["{u}@", "{u}.example.com", "{u}@@example.com", "{u} at example.com", "@example.com", "{u}@example"];
const DUPLICATED_ROWS = [4, 17, 33, 52, 80, 101, 133];
const ROWS = 150;

/** A small seeded generator, so the demo data is identical on every run and every computer. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const money = (n: number, withSeparator: boolean) => {
  const [whole, cents] = n.toFixed(2).split(".");
  return `$${withSeparator ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : whole}.${cents}`;
};

export const SAMPLE_COLUMNS = ["customer_id", "name", "email", "city", "signup_date", "age", "monthly_spend"];

export function sampleRows(): string[][] {
  const rand = mulberry32(20240601);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const usedEmails = new Set<string>();
  const rows: string[][] = [];

  for (let i = 0; i < ROWS; i++) {
    const first = pick(FIRST);
    const last = pick(LAST);
    let name = `${first} ${last}`;
    if (i % 11 === 4) name = ` ${name}`;
    if (i % 13 === 5) name = `${name} `;

    const user = `${first}.${last}`.toLowerCase();
    let email = `${user}@example.${i % 2 ? "com" : "org"}`;
    if (usedEmails.has(email)) email = `${user}${i + 1}@example.${i % 2 ? "com" : "org"}`;
    usedEmails.add(email);
    if (i % 12 === 3) email = "";
    else if (i % 19 === 7) email = BAD_EMAILS[Math.floor(i / 19) % BAD_EMAILS.length].replace("{u}", user);

    let city = pick(CITIES);
    const style = rand();
    if (style < 0.15) city = city.toLowerCase();
    else if (style < 0.27) city = city.toUpperCase();
    if (i % 17 === 2) city = ` ${city}`;
    if (i % 29 === 6) city = `${city} `;

    const year = 2022 + Math.floor(rand() * 3);
    const month = 1 + Math.floor(rand() * (year === 2024 ? 6 : 12));
    const day = 1 + Math.floor(rand() * 28);
    const dateStyle = i % 5;
    const signup =
      dateStyle === 1 ? `${pad2(day)}/${pad2(month)}/${year}`
      : dateStyle === 2 ? `${day} ${MONTHS[month - 1]} ${year}`
      : dateStyle === 3 ? `${MONTHS[month - 1]} ${day}, ${year}`
      : `${year}-${pad2(month)}-${pad2(day)}`;

    const age = i % 23 === 9 ? "" : String(18 + Math.floor(rand() * 53));
    const spend = Math.round((200 + rand() * 4800) * 100) / 100;
    const spendText = i % 3 === 1 ? money(spend, spend >= 1000) : spend.toFixed(2);

    rows.push([`C${1001 + i}`, name, email, city, signup, age, spendText]);
  }
  for (const i of DUPLICATED_ROWS) rows.push(rows[i].slice());
  return rows;
}

/** The sample as CSV text, written with the same rules the export uses. */
export function sampleCsv(): string {
  const line = (cells: string[]) => cells.map((c) => quoteField(c, ",", false)).join(",") + "\n";
  return line(SAMPLE_COLUMNS) + sampleRows().map(line).join("");
}

/** Goes through the real CSV reader, exactly like a file the user opens. */
export function sampleTable(): Table {
  return buildTable(parseRows(sampleCsv(), ","), true);
}
