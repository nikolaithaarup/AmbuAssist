import { Background } from "../../src/ui/Background";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useT } from "../../src/i18n/useT";
import PerkDetail from "../../src/features/perks/PerkDetail";

export default function DetailRoute() {
  const { lang } = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Background>
      <PerkDetail
        lang={lang}
        branchId={id}
        onSelectBranch={(id) => router.setParams({ id })}
      />
    </Background>
  );
}
