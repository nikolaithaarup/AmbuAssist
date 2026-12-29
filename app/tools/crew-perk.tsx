import { Background } from "../../src/ui/Background";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useT } from "../../src/i18n/useT";
import PerkDetail from "../../src/features/perks/PerkDetail";
import { isDemoCatalogue } from "../../src/features/perks/mode";
import { LiveOfferFeedback } from "../../src/features/perks/LiveOfferFeedback";
import { isLiveFeedbackEnabled } from "../../src/features/perks/liveFeedback";

export default function DetailRoute() {
  const { lang } = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Background>
      <PerkDetail
        lang={lang}
        demo={isDemoCatalogue}
        branchId={id}
        onSelectBranch={(id) => router.setParams({ id })}
        renderLiveFeedback={
          isLiveFeedbackEnabled ? (branch) => <LiveOfferFeedback branch={branch} lang={lang} /> : undefined
        }
      />
    </Background>
  );
}
