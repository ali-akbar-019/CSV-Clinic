import type { DatasetProfile } from "./profile";
import type { ProfileResponse } from "./profile.worker";
import type { Table } from "./types";

export interface ProfileJob {
  promise: Promise<DatasetProfile>;
  cancel: () => void;
}

export class ProfileError extends Error {
  constructor(public cancelled: boolean, message: string) {
    super(message);
  }
}

export function startProfile(
  table: Table,
  onProgress: (done: number, total: number, label: string) => void,
): ProfileJob {
  const worker = new Worker(new URL("./profile.worker.ts", import.meta.url), { type: "module" });
  let rejectJob: (e: ProfileError) => void = () => {};

  const promise = new Promise<DatasetProfile>((resolve, reject) => {
    rejectJob = reject;
    worker.onmessage = (e: MessageEvent<ProfileResponse>) => {
      const msg = e.data;
      if (msg.type === "progress") return onProgress(msg.done, msg.total, msg.label);
      worker.terminate();
      if (msg.type === "done") resolve(msg.profile);
      else
        reject(
          new ProfileError(
            false,
            msg.memory
              ? "Not enough memory to profile this dataset. Close other apps or use a smaller file."
              : "Profiling failed. Try again.",
          ),
        );
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new ProfileError(false, "Profiling stopped unexpectedly. Try again."));
    };
    worker.postMessage(table);
  });

  return {
    promise,
    cancel: () => {
      worker.terminate();
      rejectJob(new ProfileError(true, "Profiling cancelled."));
    },
  };
}
