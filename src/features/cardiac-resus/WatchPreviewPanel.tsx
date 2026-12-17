import type { ArrestSession } from "../../domain/cardiac-resus/session";
import type { WatchCommand } from "../../domain/cardiac-resus/watchPreview";

// Retired cloud simulation bridge. The local watch exercise can still use optical QR transfer.
export function WatchPreviewPanel(_props: {
  session: ArrestSession;
  apply: (command: WatchCommand) => Promise<"saved" | "rejected">;
}) { return null; }
