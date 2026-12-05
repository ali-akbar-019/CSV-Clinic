import { buildTable, parseRows } from "./csv";
import type { WorkerRequest, WorkerResponse } from "./types";

const ctx = self as unknown as {
  postMessage(message: WorkerResponse): void;
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
};

ctx.onmessage = async (e) => {
  const { file, encoding, delimiter, hasHeader } = e.data;
  try {
    const buffer = await file.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder(encoding, { fatal: true }).decode(buffer);
    } catch {
      ctx.postMessage({
        type: "error",
        kind: "encoding",
        message: `This file cannot be read as ${encoding}. Try a different encoding.`,
      });
      return;
    }
    const parsed = parseRows(text, delimiter, {
      onProgress: (rows) => ctx.postMessage({ type: "progress", rows }),
    });
    ctx.postMessage({ type: "done", table: buildTable(parsed, hasHeader) });
  } catch (err) {
    const memory = err instanceof RangeError;
    ctx.postMessage({
      type: "error",
      kind: memory ? "memory" : "parse",
      message: memory
        ? "Not enough memory to read this file. Close other apps or try a smaller file."
        : "The file could not be parsed. Check that it is a valid CSV.",
    });
  }
};
