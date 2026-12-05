import { isNumeric } from "./detect";

/** Orders two cell values: numbers by value, text naturally, empty values last. */
export function compareValues(a: string, b: string): number {
  if (a === "" && b === "") return 0;
  if (a === "") return 1;
  if (b === "") return -1;
  if (isNumeric(a) && isNumeric(b)) return Number(a) - Number(b);
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}
