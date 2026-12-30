// One JS runtime on native. On web the LockManager arbitrates across same-origin
// documents without a shared patient key, token, event stream or clock.
export type ReleaseLease = () => void;

type ExclusiveLocks = {
  request(name: string, options: LockOptions, callback: LockGrantedCallback<void>): Promise<void>;
};

export function acquireWebLease(locks?: ExclusiveLocks): Promise<ReleaseLease> {
  if (!locks?.request) return Promise.reject(new Error("Web Locks unavailable"));
  return new Promise<ReleaseLease>((resolve, reject) => {
    void locks
      .request("ambuassist.exclusive-tool.v1", { mode: "exclusive", ifAvailable: true }, (lock) => {
        if (!lock) {
          reject(new Error("Another document owns the recorder"));
          return;
        }
        return new Promise<void>((release) => resolve(release));
      })
      .catch(reject);
  });
}

export async function acquireArrestLease(): Promise<ReleaseLease> {
  if (typeof document === "undefined") return () => {};
  const release = await acquireWebLease(navigator.locks);
  const warn = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = true;
  };
  window.addEventListener("beforeunload", warn);
  return () => {
    window.removeEventListener("beforeunload", warn);
    release();
  };
}
