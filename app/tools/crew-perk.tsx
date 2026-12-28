import { useLocalSearchParams } from "expo-router";
import { useT } from "../../src/i18n/useT";
import PerkDetail from "../../src/features/perks/PerkDetail";
import { isDemo } from "../../src/features/perks/mode";

export default function DetailRoute() {
  const { lang } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PerkDetail key={id} lang={lang} demo={isDemo} branchId={id} />;
}
