import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { VgasScanner } from "./VgasScanner.web";
import { SCAN_TIMEOUT_MS } from "./scanLifecycle";

describe("VGAS photo entry", () => {
  const priorFlag = process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW;
  let ui;
  let priorImage, priorCreateUrl, priorRevokeUrl;
  const onReviewState = jest.fn();
  const onConfirm = jest.fn();
  const picture = { type: "image/png", size: 24 };
  const button = name => ui.root.findAllByType("button").find(node => node.props.children === name);

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW = "1";
    priorImage = global.Image;
    priorCreateUrl = URL.createObjectURL;
    priorRevokeUrl = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn().mockReturnValue("blob:test-photo");
    URL.revokeObjectURL = jest.fn();
    global.Image = class {
      decode() { return new Promise(() => {}); }
    };
  });

  afterEach(() => {
    act(() => ui?.unmount());
    if (priorFlag === undefined) delete process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW;
    else process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW = priorFlag;
    global.Image = priorImage;
    URL.createObjectURL = priorCreateUrl;
    URL.revokeObjectURL = priorRevokeUrl;
    jest.useRealTimers();
  });

  function beginScan() {
    act(() => { ui = TestRenderer.create(<VgasScanner isDa={false} onReviewState={onReviewState} onConfirm={onConfirm} />); });
    const picker = ui.root.findAllByType("input").find(node => !node.props.capture);
    act(() => picker.props.onChange({ currentTarget: { files: [picture], value: "scan.png" } }));
    expect(onReviewState).toHaveBeenLastCalledWith(true);
  }

  test("stopping an unresponsive photo reopens manual entry without importing", async () => {
    beginScan();
    await act(async () => button("Stop scan").props.onClick());
    expect(onReviewState).toHaveBeenLastCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test-photo");
    expect(button("Scan VGAS").props.disabled).toBe(false);
  });

  test("times out without leaving the manual form blocked", async () => {
    beginScan();
    await act(async () => { jest.advanceTimersByTime(SCAN_TIMEOUT_MS); });
    expect(onReviewState).toHaveBeenLastCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(ui.root.findByProps({ role: "status" }).props.children).toMatch(/timed out/);
  });
});
