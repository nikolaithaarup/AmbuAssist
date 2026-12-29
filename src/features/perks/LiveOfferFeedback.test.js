jest.mock("../../auth/AuthProvider", () => ({ useAuth: jest.fn() }));
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { ActiveFeedback } from "./LiveOfferFeedback";
import { OfferFeedbackScale } from "./OfferFeedback";
import { Control } from "./PerkControls";

const endpoint = "https://portal-staging.synapsestudio.dk/api/ambuassist/offer-feedback";
const identity = { branchId: "fixture-branch", offerRevision: "a".repeat(64) };
const initialFetch = global.fetch;
const reply = (myVote, positiveCount) => ({ ok: true, json: async () => ({ myVote, positiveCount }) });

afterEach(() => { global.fetch = initialFetch; });

test("live feedback shows the server count, then changes and removes the explicit vote", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(reply(null, 5))
    .mockResolvedValueOnce(reply("worked", 6))
    .mockResolvedValueOnce(reply(null, 5));
  let screen;
  await act(async () => { screen = TestRenderer.create(<ActiveFeedback identity={identity} endpoint={endpoint} lang="da" />); });
  expect(screen.root.findByType(OfferFeedbackScale).props.value).toEqual({ myVote: null, positiveCount: 5 });
  await act(async () => { screen.root.findByType(OfferFeedbackScale).props.onVote("worked"); });
  expect(JSON.parse(global.fetch.mock.calls[1][1].body).vote).toBe("worked");
  expect(screen.root.findByType(OfferFeedbackScale).props.value).toEqual({ myVote: "worked", positiveCount: 6 });
  await act(async () => { screen.root.findByType(OfferFeedbackScale).props.onVote("worked"); });
  expect(JSON.parse(global.fetch.mock.calls[2][1].body).vote).toBe(null);
  expect(screen.root.findByType(OfferFeedbackScale).props.value).toEqual({ myVote: null, positiveCount: 5 });
  await act(async () => { screen.unmount(); });
});

test("a lost write response is never presented as success; only explicit retry GET follows", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(reply(null, 5))
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce(reply("not-worked", 5));
  let screen;
  await act(async () => { screen = TestRenderer.create(<ActiveFeedback identity={identity} endpoint={endpoint} lang="da" />); });
  await act(async () => { screen.root.findByType(OfferFeedbackScale).props.onVote("not-worked"); });
  expect(screen.root.findAllByType(OfferFeedbackScale)).toHaveLength(0);
  expect(global.fetch).toHaveBeenCalledTimes(2);
  await act(async () => { screen.root.findAllByType(Control).find((c) => c.props.label === "Prøv igen").props.onPress(); });
  expect(global.fetch.mock.calls[2][1].method).toBe("GET");
  expect(screen.root.findByType(OfferFeedbackScale).props.value).toEqual({ myVote: "not-worked", positiveCount: 5 });
  await act(async () => { screen.unmount(); });
});

test("duplicate tap while saving is suppressed; unmount cancels the request", async () => {
  let complete;
  global.fetch = jest.fn()
    .mockResolvedValueOnce(reply(null, 3))
    .mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
  let screen;
  await act(async () => { screen = TestRenderer.create(<ActiveFeedback identity={identity} endpoint={endpoint} lang="en" />); });
  await act(async () => {
    const onVote = screen.root.findByType(OfferFeedbackScale).props.onVote;
    onVote("worked"); onVote("not-worked");
  });
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(screen.root.findByType(OfferFeedbackScale).props.disabled).toBe(true);
  expect(screen.root.findByType(OfferFeedbackScale).props.value).toEqual({ myVote: null, positiveCount: 3 });
  const signal = global.fetch.mock.calls[1][1].signal;
  await act(async () => { screen.unmount(); complete(reply("worked", 4)); });
  expect(signal.aborted).toBe(true);
});
