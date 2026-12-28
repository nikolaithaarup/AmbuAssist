import { useRouter } from "expo-router";
import { useT } from "../../src/i18n/useT";
import { runWebRouteTransition } from "../../src/ui/motion";
import CrewPerks from "../../src/features/perks/CrewPerks";
import { isDemo } from "../../src/features/perks/mode";

export default function DirectoryRoute() {
  const { lang } = useT();
  const router = useRouter();
  return (
    <CrewPerks
      lang={lang}
      demo={isDemo}
      onOpen={(id) =>
        runWebRouteTransition("forward", () => router.push({ pathname: "/tools/crew-perk", params: { id } }))
      }
    />
  );
}
