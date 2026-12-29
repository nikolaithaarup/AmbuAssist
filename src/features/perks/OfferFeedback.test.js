const initialFetch = global.fetch;

afterEach(() => {
  global.fetch = initialFetch;
  jest.restoreAllMocks();
});

// Read the actual flags afresh, as in three distinct web bundles. Even a
// stray live flag must not enable a backend on either fictional catalogue.
test.each([
  ["presenter", { EXPO_PUBLIC_CREW_PERKS_DEMO: "1", EXPO_PUBLIC_CREW_PERKS_FEEDBACK: "1" }],
  ["protected", { EXPO_PUBLIC_CREW_PERKS_REVIEW: "1", EXPO_PUBLIC_CREW_PERKS_FEEDBACK: "1" }],
  ["default", {}],
])("%s offer feedback respects catalogue and access boundaries", async (name, flags) => {
  const env = { ...process.env };
  delete env.EXPO_PUBLIC_CREW_PERKS_DEMO;
  delete env.EXPO_PUBLIC_CREW_PERKS_REVIEW;
  delete env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK;
  jest.replaceProperty(process, "env", { ...env, ...flags });
  global.fetch = jest.fn();

  await jest.isolateModulesAsync(async () => {
    const React = require("react");
    const { act, create } = require("react-test-renderer");
    const { isDemo, isDemoCatalogue } = require("./mode");
    const { isLiveFeedbackEnabled } = require("./liveFeedback");
    const { DemoOfferFeedback, OfferFeedbackScale } = require("./OfferFeedback");
    expect(isDemo).toBe(name === "presenter");
    expect(isDemoCatalogue).toBe(name !== "default");
    expect(isLiveFeedbackEnabled).toBe(false);

    let screen;
    const render = (id) => React.createElement(DemoOfferFeedback, { branchId: id, lang: "da" });
    await act(async () => { screen = create(render("demo-branch-ballerup")); });
    if (name === "default") {
      expect(screen.toJSON()).toBeNull();
    } else {
      const scale = () => screen.root.findByType(OfferFeedbackScale).props;
      expect(scale().demo).toBe(true);
      expect(scale().value).toEqual({ myVote: null, positiveCount: 0 });
      await act(async () => { scale().onVote("worked"); });
      expect(scale().value).toEqual({ myVote: "worked", positiveCount: 1 });
      await act(async () => { scale().onVote("not-worked"); });
      expect(scale().value).toEqual({ myVote: "not-worked", positiveCount: 0 });
      await act(async () => { scale().onVote("not-worked"); });
      expect(scale().value).toEqual({ myVote: null, positiveCount: 0 });
    }
    for (const id of ["demo-branch-unknown", "fixture-branch"]) {
      await act(async () => { screen.update(render(id)); });
      expect(screen.toJSON()).toBeNull();
    }
    await act(async () => { screen.unmount(); });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
