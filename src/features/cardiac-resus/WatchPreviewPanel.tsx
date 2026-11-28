import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import type { ArrestSession } from "../../domain/cardiac-resus/session";
import { watchSnapshot, type WatchCommand } from "../../domain/cardiac-resus/watchPreview";
import { theme } from "../../ui/theme";

type Room = { code: string; owner: string };
type Ack = "saved" | "rejected";
async function request<T>(body: object): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch("/api/watch-session", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("Watch bridge unavailable");
    return await response.json() as T;
  } finally { clearTimeout(timeout); }
}

export function WatchPreviewPanel({ session, apply }: { session: ArrestSession; apply: (command: WatchCommand) => Promise<Ack> }) {
  const enabled = Platform.OS === "web" && process.env.EXPO_PUBLIC_WATCH_SIMULATION_ENABLED === "true";
  const [room, setRoom] = useState<Room | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const shareWatchLink = async (code: string) => {
    if (Platform.OS !== "web") return;
    const url = window.location.origin + "/watch#" + code;
    try {
      if (navigator.share) await navigator.share({ title: "AmbuAssist · ur simulation", url });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(url); setStatus("Link kopieret · send det til dit ur"); }
      else setStatus("Kopiér linket nedenfor");
    } catch { setStatus("Del linket nedenfor manuelt"); }
  };
  const current = useRef({ session, apply });
  current.current = { session, apply };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!room) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let ack: Record<string, Ack> = {};
    const tick = async () => {
      if (stopped || current.current.session.status !== "active") return;
      try {
        const response = await request<{ commands: WatchCommand[] }>({ op: "host", ...room, snapshot: watchSnapshot(current.current.session), ack });
        if (stopped) return;
        ack = {};
        for (const command of response.commands) {
          if (stopped || current.current.session.status !== "active") return;
          ack[command.id] = await current.current.apply(command);
        }
        if (!stopped) setStatus("Synkronisering aktiv · kun simulation");
      } catch { if (!stopped) setStatus("Ingen forbindelse · brug telefonens timer"); }
      finally { if (!stopped) timer = setTimeout(tick, 2000); }
    };
    void tick();
    return () => { stopped = true; clearTimeout(timer); void request({ op: "close", ...room }).catch(() => undefined); };
  }, [room]);
  if (!enabled || session.status !== "active") return null;
  const connect = async () => {
    setBusy(true);
    try {
      const next = await request<Room>({ op: "create", snapshot: watchSnapshot(session) });
      if (mounted.current && current.current.session.status === "active") setRoom(next);
      else void request({ op: "close", ...next }).catch(() => undefined);
    } catch { if (mounted.current) setStatus("Urforbindelsen kunne ikke oprettes"); }
    finally { if (mounted.current) setBusy(false); }
  };
  return <View style={{ gap: 8, padding: 12, borderWidth: 1, borderColor: theme.colors.divider, borderRadius: 12 }}>
    <Text style={{ color: theme.colors.accent, fontWeight: "800" }}>Apple Watch · simulation</Text>
    <Text style={{ color: theme.colors.mutedText }}>Kun testdata. Telefonen skal være åben og online.</Text>
    {room ? <>
      <Text selectable style={{ color: theme.colors.text, fontSize: 16, fontWeight: "800" }}>{room.code.toUpperCase().match(/.{1,4}/g)?.join(" ")}</Text>
      <Pressable onPress={() => void shareWatchLink(room.code)}><Text style={{ color: theme.colors.accent, fontWeight: "800" }}>Del urlink</Text></Pressable>
      <Text selectable style={{ color: theme.colors.mutedText }}>{Platform.OS === "web" ? window.location.origin + "/watch#" + room.code : ""}</Text>
      <Pressable onPress={() => { setRoom(null); setStatus("Afbrudt"); }}><Text style={{ color: theme.colors.accent }}>Afbryd ur</Text></Pressable>
    </> : <Pressable disabled={busy} onPress={() => void connect()}><Text style={{ color: theme.colors.accent, fontWeight: "800" }}>{busy ? "Forbinder…" : "Forbind Apple Watch"}</Text></Pressable>}
    {status ? <Text style={{ color: theme.colors.mutedText }}>{status}</Text> : null}
  </View>;
}
