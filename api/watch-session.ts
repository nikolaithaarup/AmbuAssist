// Retired cloud bridge. Clinical session data must never reach this endpoint.
type Response = { setHeader(name: string, value: string): void; status(code: number): Response; json(body: unknown): void };
export default function handler(_request: unknown, response: Response) {
  response.setHeader("Cache-Control", "no-store, private");
  response.status(404).json({ error: "disabled" });
}
