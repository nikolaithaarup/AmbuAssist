import { useContext } from "react";
import { Platform, type ViewStyle } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

// Modal portals render outside the Screen padding. Keep their side controls
// clear of either system edge, including after a change of orientation.
export function useDialogInsets(gutter = 0): ViewStyle {
  const insets = useContext(SafeAreaInsetsContext);
  const padding = (side: "left" | "right") => {
    const native = insets?.[side] ?? 0;
    if (Platform.OS !== "web") return native + gutter;
    return `calc(${gutter}px + max(${native}px, var(--ambu-safe-${side}, env(safe-area-inset-${side}, 0px))))` as unknown as number;
  };
  return { paddingLeft: padding("left"), paddingRight: padding("right") };
}
