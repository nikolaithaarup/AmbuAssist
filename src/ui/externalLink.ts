import { Platform } from "react-native";

// RN Web delegates Enter on a link to the browser. A role on a div is
// insufficient. Supply a real anchor, without a second imperative opener.
export function externalLink(url: string | undefined, openNative: () => void) {
  if (Platform.OS !== "web") return { onPress: openNative };
  if (!url || !/^https?:\/\//i.test(url)) return { disabled: true };
  return { href: url, hrefAttrs: { target: "_blank", rel: "noopener noreferrer" } };
}
