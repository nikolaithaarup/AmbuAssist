export const SCAN_TIMEOUT_MS = 30_000;

export type ScanWorker = {
  terminate(): Promise<unknown>;
};

export function stopScanWorker(worker: ScanWorker) {
  // A failed or hung worker shutdown must not keep the interface blocked.
  void Promise.resolve().then(() => worker.terminate()).catch(() => undefined);
}

export function scanStep<T>(pending: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener("abort", abort);
      reject(new Error("Scan interrupted"));
    };
    void pending.then(
      value => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      error => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
}

export async function scanWithWorker<W extends ScanWorker, T>(
  start: () => Promise<W>,
  run: (worker: W) => Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  if (signal.aborted) throw new Error("Scan interrupted");
  let worker: W | undefined;
  const startup = Promise.resolve().then(() => {
    if (signal.aborted) throw new Error("Scan interrupted");
    return start();
  }).then(instance => {
    if (signal.aborted) stopScanWorker(instance);
    else worker = instance;
    return instance;
  });
  try {
    const active = await scanStep(startup, signal);
    if (signal.aborted) throw new Error("Scan interrupted");
    return await scanStep(run(active), signal);
  } finally {
    if (worker) stopScanWorker(worker);
  }
}
