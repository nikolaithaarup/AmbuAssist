import { Background } from "../../src/ui/Background";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useT } from "../../src/i18n/useT";
import PerkDetail from "../../src/features/perks/PerkDetail";
import { isDemo } from "../../src/features/perks/mode";

export default function DetailRoute() {
  const { lang } = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Background>
      <PerkDetail lang={lang} demo={isDemo} branchId={id} onSelectBranch={(id) => router.setParams({ id })} />
    </Background>
  );
}
