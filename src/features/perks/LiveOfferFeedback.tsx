import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Platform, Text, View } from "react-native";
import { useAuth } from "../../auth/AuthProvider";
import type { Branch, Language } from "./directory";
import {
  createFeedbackClient, eligibleFeedbackAccount, feedbackEndpoint, feedbackIdentity,
  isLiveFeedbackEnabled, type FeedbackIdentity, type LiveFeedback,
} from "./liveFeedback";
import { nextVote, type Vote } from "./feedback";
import { OfferFeedbackScale } from "./OfferFeedback";
import { Control, styles as s } from "./PerkControls";

const online = () => typeof navigator !== "undefined" && navigator.onLine !== false;
const serverOnline = () => false;
function subscribeConnection(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

export function LiveOfferFeedback({ branch, lang }: { branch: Branch; lang: Language }) {
  // This component is only rendered by a protected real detail route.
  const { state, accessCheck } = useAuth();
  const connected = useSyncExternalStore(subscribeConnection, online, serverOnline);
  const identity = feedbackIdentity(branch);
  const account = eligibleFeedbackAccount(state, accessCheck);
  const endpoint = feedbackEndpoint();
  if (!isLiveFeedbackEnabled || Platform.OS !== "web" || !identity || !endpoint || !account) return null;
  if (!connected) {
    return <Text style={s.small}>{lang === "da" ? "Feedback er utilgængelig offline." : "Feedback is unavailable offline."}</Text>;
  }
  return <ActiveFeedback
    key={[account, identity.branchId, identity.offerRevision].join(":")}
    identity={identity} endpoint={endpoint} lang={lang}
  />;
}

export function ActiveFeedback({
  identity, endpoint, lang,
}: { identity: FeedbackIdentity; endpoint: string; lang: Language }) {
  const [value, setValue] = useState<LiveFeedback | null>(null);
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const tr = (da: string, en: string) => lang === "da" ? da : en;

  async function submit(vote?: "worked" | "not-worked" | null) {
    if (busy.current) return;
    busy.current = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    request.current = controller;
    setPending(true);
    setFailed(false);
    try {
      const result = await createFeedbackClient(endpoint)(identity, controller.signal, vote);
      if (request.current !== controller) return;
      if (controller.signal.aborted) throw new Error("FEEDBACK_TIMEOUT");
      setValue(result);
    } catch {
      if (request.current !== controller) return;
      // A lost response can mean a committed write. Never invent zero or
      // automatically retry a POST. Reload the server state on explicit retry.
      setValue(null);
      setFailed(true);
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        busy.current = false;
        setPending(false);
      }
    }
  }

  useEffect(() => {
    void submit();
    return () => {
      const previous = request.current;
      request.current = null;
      busy.current = false;
      previous?.abort();
    };
    // Authoritative identity is fixed for this keyed component. Auth change,
    // revision change, branch switch, offline and unmount retire it entirely.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.branchId, identity.offerRevision, endpoint]);

  if (!value) {
    return <View style={s.row}>
      <Text accessibilityLiveRegion="polite" style={[s.small, s.fill]}>
        {failed
          ? tr("Feedback kunne ikke bekræftes.", "Feedback could not be confirmed.")
          : tr("Henter feedback...", "Loading feedback...")}
      </Text>
      {failed && <Control plain label={tr("Prøv igen", "Retry")} onPress={() => void submit()}>
        <Text style={s.link}>{tr("Prøv igen", "Retry")}</Text>
      </Control>}
    </View>;
  }
  const status = pending
    ? tr("Gemmer feedback...", "Saving feedback...")
    : value.myVote === "not-worked"
      ? tr("Tak. Svaret indgår i privat gennemgang.", "Thanks. Feedback goes to private review.")
      : "";
  const onVote = (pressed: Vote) => {
    if (!pending && !busy.current) void submit(nextVote(value.myVote, pressed));
  };
  return <OfferFeedbackScale lang={lang} value={value} onVote={onVote} disabled={pending} status={status} />;
}
