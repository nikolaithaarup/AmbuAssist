import { createGeocodeQuota, verifiedGeocodeSubject } from "../src/server/geocodeAccess";
const takeQuota = createGeocodeQuota();
import { reverseGeocodeCandidatesWithDar } from "../src/server/destinationGeocoder";

type HeaderValue = string | string[] | undefined;

type VercelRequestLike = {
  body?: unknown;
  headers: Record<string, HeaderValue>;
  method?: string;
};

type VercelResponseLike = {
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
};

function header(request: VercelRequestLike, name: string): string | undefined {
  const value = request.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function json(
  response: VercelResponseLike,
  body: unknown,
  status: number,
): void {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Content-Security-Policy", "default-src 'none'");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.status(status).json(body);
}

function isSameOrigin(request: VercelRequestLike): boolean {
  const origin = header(request, "origin");
  const host = header(request, "x-forwarded-host") ?? header(request, "host");
  const protocol = header(request, "x-forwarded-proto") ?? "https";
  if (!origin || !host || origin !== `${protocol}://${host}`) return false;

  const fetchSite = header(request, "sec-fetch-site");
  return !fetchSite || fetchSite === "same-origin";
}

function requestBody(request: VercelRequestLike): unknown {
  if (typeof request.body === "string") return JSON.parse(request.body);
  return request.body;
}

function logProviderFailure(error: unknown): void {
  const name = error instanceof Error ? error.name : "UnknownError";
  const category =
    name === "DestinationProviderAuthError"
      ? "authentication"
      : name === "DestinationProviderError"
        ? "provider"
        : name === "TimeoutError" || name === "AbortError"
          ? "timeout"
          : "network";
  const status =
    error instanceof Error
      ? error.message.match(/HTTP (\d{3})/u)?.[1] ?? "unavailable"
      : "unavailable";
  console.error("Destination geocoder request failed.", { category, status });
}

export default async function handler(
  request: VercelRequestLike,
  response: VercelResponseLike,
): Promise<void> {
  if(request.method==="GET"){
    const subject=await verifiedGeocodeSubject(request.headers).catch(()=>null);
    json(response,{enabled:!!subject && !!process.env.DATAFORDELER_CLIENT_ID && !!process.env.DATAFORDELER_CLIENT_SECRET},200);
    return;
  }
  if (request.method !== "POST") {
    json(response, { error: "method_not_allowed" }, 405);
    return;
  }
  if (!isSameOrigin(request)) {
    json(response, { error: "forbidden_origin" }, 403);
    return;
  }
  if (!header(request, "content-type")?.startsWith("application/json")) {
    json(response, { error: "invalid_content_type" }, 415);
    return;
  }

  const subject=await verifiedGeocodeSubject(request.headers).catch(()=>null);
  if(!subject) return json(response,{error:"entitlement_required"},403);
  if(!takeQuota(subject)) return json(response,{error:"rate_limited"},429);
  let body: unknown;
  try {
    body = requestBody(request);
  } catch {
    json(response, { error: "invalid_request" }, 400);
    return;
  }

  const latitude = (body as Record<string, unknown>)?.latitude;
  const longitude = (body as Record<string, unknown>)?.longitude;
  if (typeof latitude!=="number" || typeof longitude!=="number" || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180 || Object.keys(body as object).length!==2) {
    json(response, { error: "invalid_coordinates" }, 400);
    return;
  }

  const clientId = process.env.DATAFORDELER_CLIENT_ID ?? "";
  const clientSecret = process.env.DATAFORDELER_CLIENT_SECRET ?? "";
  if (!clientId || !clientSecret) {
    json(response, { error: "provider_not_configured" }, 503);
    return;
  }

  try {
    const addresses = await reverseGeocodeCandidatesWithDar(
      { latitude, longitude },
      { clientId, clientSecret },
    );
    json(response, { addresses }, 200);
  } catch (error) {
    logProviderFailure(error);
    json(response, { error: "provider_unavailable" }, 502);
  }
}
