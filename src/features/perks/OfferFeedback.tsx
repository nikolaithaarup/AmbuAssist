import { useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { HomeIcon } from "../../ui/HomeNavigation";
import { theme } from "../../ui/theme";
import type { Language } from "./directory";
import { Control, c, styles as s } from "./PerkControls";
import {
  demoFeedback,
  emptyDemoVotes,
  isFictionalOffer,
  toggleDemoVote,
  type DemoVotes,
  type Vote,
} from "./feedback";
import { isDemoCatalogue } from "./mode";

// Deliberately isolated browser-memory fixture. No Portal identity, network,
// client storage, location or merchant information. Refresh clears the votes.
let votes: DemoVotes = emptyDemoVotes;
const listeners = new Set<() => void>();
export function resetReviewVotes() {
  votes = emptyDemoVotes;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const snapshot = () => votes;
const serverSnapshot = () => emptyDemoVotes;
function press(branchId: string, vote: Vote) {
  if (!isDemoCatalogue || typeof window === "undefined" || !isFictionalOffer(branchId)) return;
  votes = toggleDemoVote(votes, branchId, vote);
  listeners.forEach((listener) => listener());
}

export function DemoOfferFeedback({ branchId, lang }: { branchId: string; lang: Language }) {
  const values = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  if (!isDemoCatalogue || !isFictionalOffer(branchId)) return null;
  const { myVote, positiveCount } = demoFeedback(values, branchId);
  const tr = (da: string, en: string) => lang === "da" ? da : en;
  const status = myVote === "worked"
    ? tr("Positiv erfaring valgt i demoen.", "Positive experience selected in the demo.")
    : myVote === "not-worked"
      ? tr("Ved aktivering sendes negative svar til privat gennemgang.", "Once enabled, negative feedback goes to private review.")
      : "";
  return <OfferFeedbackScale lang={lang} value={{ myVote, positiveCount }} onVote={(vote) => press(branchId, vote)} demo status={status} />;
}

export function OfferFeedbackScale({
  lang, value, onVote, demo = false, disabled = false, status = "",
}: {
  lang: Language; value: { myVote: Vote | null; positiveCount: number };
  onVote: (vote: Vote) => void; demo?: boolean; disabled?: boolean; status?: string;
}) {
  const { myVote, positiveCount } = value;
  const tr = (da: string, en: string) => lang === "da" ? da : en;
  const positiveLabel = positiveCount === 1
    ? tr("1 positiv erfaring", "1 positive experience")
    : tr(positiveCount + " positive erfaringer", positiveCount + " positive experiences");
  return (
    <View testID="perk-offer-feedback" style={local.feedback}>
      <View style={local.line}>
        <Text style={[s.small, local.question]}>
          {tr("Fik du rabatten?", "Did you get the discount?")}
        </Text>
        <View
          role="group"
          accessibilityLabel={tr(
            "Feedback om rabatten · " + positiveLabel + (demo ? ", kun demo" : ""),
            "Discount feedback · " + positiveLabel + (demo ? ", demo only" : ""),
          )}
          style={local.scale}
        >
          <Control
            label={tr("Ja, rabatten virkede", "Yes, the discount worked")}
            selected={myVote === "worked"}
            onPress={() => onVote("worked")}
            disabled={disabled}
            plain
            style={local.button}
          >
            <HomeIcon name="thumb" size={18} color={myVote === "worked" ? c.headingAccent : c.mutedText} />
            <Text
              testID="perk-positive-count"
              aria-hidden
              style={[s.label, { color: myVote === "worked" ? c.headingAccent : c.mutedText }]}
            >
              {positiveCount}
            </Text>
          </Control>
          <View aria-hidden style={local.divider} />
          <Control
            label={tr("Nej, rabatten virkede ikke", "No, the discount did not work")}
            selected={myVote === "not-worked"}
            onPress={() => onVote("not-worked")}
            disabled={disabled}
            plain
            style={local.button}
          >
            <View style={{ transform: [{ scaleY: -1 }] }}>
              <HomeIcon name="thumb" size={18} color={myVote === "not-worked" ? c.headingAccent : c.mutedText} />
            </View>
          </Control>
        </View>
      </View>
      {(demo || !!status) && <Text accessibilityLiveRegion="polite" style={s.small}>
        {demo && tr("DEMO · Intet sendes.", "DEMO · Nothing is sent.")}
        {!!status && ((demo ? " " : "") + status)}
      </Text>}
    </View>
  );
}

const local = StyleSheet.create({
  feedback: { gap: theme.spacing.xxs },
  line: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: theme.spacing.xxs },
  question: { flexShrink: 1, fontWeight: "600" },
  scale: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: c.divider, borderRadius: theme.radii.control, padding: 1, gap: 1 },
  button: { minWidth: 44, minHeight: 44, paddingHorizontal: 10, borderRadius: theme.radii.control },
  divider: { width: 1, height: 22, backgroundColor: c.divider },
});
