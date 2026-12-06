import { scanStep, scanWithWorker } from "./scanLifecycle";

describe("VGAS browser scan lifecycle", () => {
  function pending<T>() {
    let finish!: (value: T) => void;
    const promise = new Promise<T>(resolve => { finish = resolve; });
    return { finish, promise };
  }

  test("stopping an unresponsive step releases the review without waiting", async () => {
    const signal = new AbortController();
    const decode = pending<string>();
    const result = scanStep(decode.promise, signal.signal);
    signal.abort();
    await expect(result).rejects.toThrow("Scan interrupted");
    decode.finish("late image");
  });

  test("terminates a worker that starts after the scan is stopped", async () => {
    const signal = new AbortController();
    const worker = { terminate: jest.fn().mockResolvedValue(undefined) };
    const startup = pending<typeof worker>();
    const run = jest.fn().mockResolvedValue("reading");
    const result = scanWithWorker(() => startup.promise, run, signal.signal);
    await Promise.resolve();
    signal.abort();
    await expect(result).rejects.toThrow("Scan interrupted");
    startup.finish(worker);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
  });

  test("does not wait for a worker's shutdown once a scan ends", async () => {
    const worker = { terminate: jest.fn().mockImplementation(() => new Promise(() => {})) };
    await expect(scanWithWorker(async () => worker, async () => "reading", new AbortController().signal))
      .resolves.toBe("reading");
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  test("stopping a running OCR job ignores its late result and cleans up", async () => {
    const signal = new AbortController();
    const worker = { terminate: jest.fn().mockRejectedValue(new Error("already disconnected")) };
    const reading = pending<string>();
    const running = pending<null>();
    const result = scanWithWorker(async () => worker, () => {
      running.finish(null);
      return reading.promise;
    }, signal.signal);
    await running.promise;
    signal.abort();
    await expect(result).rejects.toThrow("Scan interrupted");
    reading.finish("late reading");
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });
});
