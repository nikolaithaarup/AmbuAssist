import handler from "../../api/watch-session";

test("the legacy cloud bridge remains disabled without parsing request data", () => {
  const prior = process.env.WATCH_SIMULATION_ENABLED;
  process.env.WATCH_SIMULATION_ENABLED = "true";
  try {
    const request = Object.defineProperty({}, "body", {
      get() { throw new Error("Disabled endpoint must not read the body"); },
    });
    const response = {
      setHeader: jest.fn(), status: jest.fn(), json: jest.fn(),
    };
    response.status.mockReturnValue(response);
    handler(request, response);
    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.json).toHaveBeenCalledWith({ error: "disabled" });
    expect(response.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store, private");
  } finally {
    if (prior === undefined) delete process.env.WATCH_SIMULATION_ENABLED;
    else process.env.WATCH_SIMULATION_ENABLED = prior;
  }
});
