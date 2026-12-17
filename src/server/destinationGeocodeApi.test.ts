import handler from "../../api/destination-geocode";
import { reverseGeocodeCandidatesWithDar } from "./destinationGeocoder";

jest.mock("./destinationGeocoder", () => ({
  reverseGeocodeCandidatesWithDar: jest.fn(),
}));

const mockedReverseGeocode = jest.mocked(reverseGeocodeCandidatesWithDar);
const originalApproval = process.env.AMBUASSIST_DESTINATION_REMOTE_GPS_APPROVED;
const originalClientId = process.env.DATAFORDELER_CLIENT_ID;
const originalClientSecret = process.env.DATAFORDELER_CLIENT_SECRET;

function request(
  headers: Record<string, string>,
  body: unknown = { latitude: 55.6761, longitude: 12.5683 },
) {
  return {
    method: "POST",
    headers: {
      host: "ambuassist.synapsestudio.dk",
      "x-forwarded-proto": "https",
      ...Object.fromEntries(
        Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]),
      ),
    },
    body,
  };
}

function response() {
  const result = {
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    statusCode: 200,
  };
  const adapter = {
    json(body: unknown) {
      result.body = body;
    },
    setHeader(name: string, value: string) {
      result.headers[name] = value;
    },
    status(code: number) {
      result.statusCode = code;
      return adapter;
    },
  };
  return { adapter, result };
}

async function invoke(headers: Record<string, string>, body?: unknown) {
  const { adapter, result } = response();
  await handler(request(headers, body), adapter);
  return result;
}

describe("destination geocoder API boundary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AMBUASSIST_DESTINATION_REMOTE_GPS_APPROVED = "true";
    process.env.DATAFORDELER_CLIENT_ID = "configured-client";
    process.env.DATAFORDELER_CLIENT_SECRET = "configured-secret";
  });

  afterAll(() => {
    if (originalApproval === undefined) delete process.env.AMBUASSIST_DESTINATION_REMOTE_GPS_APPROVED;
    else process.env.AMBUASSIST_DESTINATION_REMOTE_GPS_APPROVED = originalApproval;
    process.env.DATAFORDELER_CLIENT_ID = originalClientId;
    process.env.DATAFORDELER_CLIENT_SECRET = originalClientSecret;
  });

  test("rejects GPS before provider access when approval is absent, even with credentials", async () => {
    delete process.env.AMBUASSIST_DESTINATION_REMOTE_GPS_APPROVED;
    const result = await invoke({ "Content-Type": "application/json", Origin: "https://ambuassist.synapsestudio.dk" });
    expect(result.statusCode).toBe(404);
    expect(mockedReverseGeocode).not.toHaveBeenCalled();
    expect(result.headers["Cache-Control"]).toBe("no-store");
  });
  test("rejects additional data rather than processing a patient-bearing payload", async () => {
    const result = await invoke({ "Content-Type": "application/json", Origin: "https://ambuassist.synapsestudio.dk" }, { latitude: 55, longitude: 12, extra: "SYNTHETIC" });
    expect(result.statusCode).toBe(400);
    expect(mockedReverseGeocode).not.toHaveBeenCalled();
  });
  test("rejects requests without a matching browser origin", async () => {
    const result = await invoke({ "Content-Type": "application/json" });
    expect(result.statusCode).toBe(403);
    expect(mockedReverseGeocode).not.toHaveBeenCalled();
  });

  test("rejects cross-site fetch metadata even when Origin is spoofed", async () => {
    const result = await invoke({
      "Content-Type": "application/json",
      Origin: "https://ambuassist.synapsestudio.dk",
      "Sec-Fetch-Site": "cross-site",
    });
    expect(result.statusCode).toBe(403);
    expect(mockedReverseGeocode).not.toHaveBeenCalled();
  });

  test("accepts a same-origin Node.js serverless request", async () => {
    mockedReverseGeocode.mockResolvedValue([{
      street: "Testvej",
      streetNumber: "1",
      postalCode: "2100",
      city: "København Ø",
      formattedAddress: "Testvej 1, 2100 København Ø",
    }]);
    const result = await invoke({
      "Content-Type": "application/json",
      Origin: "https://ambuassist.synapsestudio.dk",
      "Sec-Fetch-Site": "same-origin",
    });
    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({
      addresses: [{ formattedAddress: "Testvej 1, 2100 København Ø" }],
    });
    expect(mockedReverseGeocode).toHaveBeenCalledWith(
      { latitude: 55.6761, longitude: 12.5683 },
      { clientId: "configured-client", clientSecret: "configured-secret" },
    );
  });

  test("does not leak provider authentication failures", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockedReverseGeocode.mockRejectedValue(new Error("credential detail"));
    const result = await invoke({
      "Content-Type": "application/json",
      Origin: "https://ambuassist.synapsestudio.dk",
    });
    expect(result.statusCode).toBe(502);
    expect(result.body).toEqual({ error: "provider_unavailable" });
    expect(log).toHaveBeenCalledWith("Destination geocoder request failed.", {
      category: "network",
      status: "unavailable",
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain("credential detail");
    log.mockRestore();
  });
});
