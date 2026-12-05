import { profileDataset, type DatasetProfile } from "./profile";
import type { Table } from "./types";

export type ProfileResponse =
  | { type: "progress"; done: number; total: number; label: string }
  | { type: "done"; profile: DatasetProfile }
  | { type: "error"; memory: boolean };

const ctx = self as unknown as {
  postMessage(message: ProfileResponse): void;
  onmessage: ((e: MessageEvent<Table>) => void) | null;
};

ctx.onmessage = (e) => {
  try {
    const profile = profileDataset(e.data, (done, total, label) =>
      ctx.postMessage({ type: "progress", done, total, label }),
    );
    ctx.postMessage({ type: "done", profile });
  } catch (err) {
    ctx.postMessage({ type: "error", memory: err instanceof RangeError });
  }
};
