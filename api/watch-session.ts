// Opt-in simulation-only bridge. No patient identifiers or notes are accepted.
import { createHash, randomBytes } from "node:crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

type Request = { method?: string; body?: unknown; headers: Record<string, string | string[] | undefined> };
type Response = { setHeader(name: string, value: string): void; status(code: number): Response; json(body: unknown): void };
type Command = { id: string; action: string; occurredAt: number; status: "pending" | "saved" | "rejected" };
type Snapshot = { startedAt: number; cycleAnchor: number; cycleDuration: number; adrenalineAnchor: number | null };
type Room = { ownerHash: string; expiresAt: Timestamp; heartbeat: number; snapshot: Snapshot; commands: Command[]; closed: boolean };
const actions = new Set(["adrenaline", "amiodarone", "shock_vf", "shock_pvt", "no_shock"]);
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
function parseSnapshot(v: unknown): Snapshot | null {
  if (!object(v) || !num(v.startedAt) || !num(v.cycleAnchor) || !num(v.cycleDuration) ||
      v.cycleDuration < 1 || v.cycleDuration > 600 || !(v.adrenalineAnchor === null || num(v.adrenalineAnchor))) return null;
  return { startedAt: v.startedAt, cycleAnchor: v.cycleAnchor, cycleDuration: v.cycleDuration, adrenalineAnchor: typeof v.adrenalineAnchor === "number" ? v.adrenalineAnchor : null };
}
function database() {
  const name = "ambuassist-watch-simulation";
  const app = getApps().find(a => a.name === name) ?? initializeApp({
    credential: cert(JSON.parse(process.env.WATCH_FIREBASE_SERVICE_ACCOUNT_JSON ?? "")),
  }, name);
  return getFirestore(app);
}

export default async function handler(req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store, private");
  if (process.env.WATCH_SIMULATION_ENABLED !== "true" || process.env.VERCEL_ENV === "production") return res.status(404).json({ error: "disabled" });
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  let input: unknown = req.body;
  try { if (typeof input === "string") input = JSON.parse(input); } catch { return res.status(400).json({ error: "body" }); }
  if (!object(input)) return res.status(400).json({ error: "body" });
  const now = Date.now();
  try {
    const collection = database().collection("watchSimulationRooms");
    if (input.op === "create") {
      const snapshot = parseSnapshot(input.snapshot);
      if (!snapshot || snapshot.startedAt > now + 5000 || snapshot.startedAt < now - 7200000) return res.status(400).json({ error: "snapshot" });
      const code = randomBytes(10).toString("hex");
      const owner = randomBytes(32).toString("hex");
      await collection.doc(hash(code)).create({ ownerHash: hash(owner), expiresAt: Timestamp.fromMillis(now + 7200000),
        heartbeat: now, snapshot, commands: [], closed: false } satisfies Room);
      return res.status(200).json({ code, owner });
    }
    if (typeof input.code !== "string" || !/^[0-9a-f]{20}$/.test(input.code)) return res.status(400).json({ error: "code" });
    const doc = collection.doc(hash(input.code));
    const body = input;
    const result = await database().runTransaction(async tx => {
      const record = await tx.get(doc);
      if (!record.exists) return { status: 404, value: { error: "unknown" } };
      const room = record.data() as Room;
      if (room.closed || room.expiresAt.toMillis() <= now) return { status: 410, value: { error: "closed" } };
      const owner = typeof body.owner === "string" && hash(body.owner) === room.ownerHash;
      if (body.op === "close" && owner) {
        tx.delete(doc); return { status: 200, value: { ok: true } };
      }
      if (body.op === "host" && owner) {
        const snapshot = parseSnapshot(body.snapshot);
        if (!snapshot || snapshot.startedAt !== room.snapshot.startedAt) return { status: 400, value: { error: "snapshot" } };
        const ack = object(body.ack) ? body.ack : {};
        const commands = room.commands.map(c => c.status === "pending" && (ack[c.id] === "saved" || ack[c.id] === "rejected") ? { ...c, status: ack[c.id] as "saved" | "rejected" } : c);
        tx.update(doc, { snapshot, commands, heartbeat: now });
        return { status: 200, value: { commands: commands.filter(c => c.status === "pending") } };
      }
      if (body.op === "watch" || body.op === "record") {
        const fresh = now - room.heartbeat < 15000;
        if (body.op === "record") {
          const command = body.command;
          if (!object(command) || typeof command.id !== "string" || !/^[0-9a-f-]{36}$/i.test(command.id) ||
              typeof command.action !== "string" || !actions.has(command.action)) return { status: 400, value: { error: "command" } };
          const existing = room.commands.find(c => c.id === command.id);
          if (!existing) {
            if (!fresh || room.commands.length >= 120) return { status: 409, value: { error: "host unavailable or room full" } };
            if (!num(command.occurredAt) || command.occurredAt < room.snapshot.startedAt || command.occurredAt > now + 5000 || command.occurredAt < now - 30000)
              return { status: 400, value: { error: "timestamp" } };
            room.commands.push({ id: command.id, action: command.action, occurredAt: command.occurredAt, status: "pending" });
            tx.update(doc, { commands: room.commands });
          }
        }
        return { status: 200, value: { snapshot: room.snapshot, fresh, commands: room.commands.map(c => ({ id: c.id, status: c.status })) } };
      }
      return { status: 403, value: { error: "denied" } };
    });
    return res.status(result.status).json(result.value);
  } catch {
    return res.status(503).json({ error: "bridge unavailable" });
  }
}
