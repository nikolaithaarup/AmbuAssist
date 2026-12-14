import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../../ui/theme";

type Option<T extends string> = { value: T; name: string };

/** Opt-in navigation for multi-tool assessment pages, not for calculators or menus. */
export function AssessmentTabs<T extends string>({
  options,
  selected,
  onSelect,
}: {
  options: readonly Option<T>[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  const [focused, setFocused] = useState<T | null>(null);

  return (
    <View accessibilityRole="tablist" testID="assessment-tabs" style={styles.group}>
      {options.map(({ value, name }) => {
        const active = value === selected;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityLabel={name}
            accessibilityState={{ selected: active }}
            aria-selected={active}
            onFocus={() => setFocused(value)}
            onBlur={() => setFocused(null)}
            onPress={() => onSelect(value)}
            style={({ pressed }) => [
              styles.tab,
              active && styles.active,
              pressed && styles.pressed,
              focused === value && styles.focused,
            ]}
          >
            <Text style={[styles.label, active && styles.activeLabel]}>{name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: "row",
    gap: 4,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.cardBorder,
    marginBottom: 4,
  },
  tab: {
    minHeight: 48,
    minWidth: 44,
    flex: 1,
    paddingHorizontal: 3,
    paddingVertical: 6,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderBottomWidth: 2,
    borderColor: "transparent",
  },
  active: { borderBottomColor: theme.colors.headingAccent },
  pressed: { backgroundColor: theme.colors.pressed },
  focused: {
    borderTopColor: theme.colors.accentMuted,
    borderLeftColor: theme.colors.accentMuted,
    borderRightColor: theme.colors.accentMuted,
    backgroundColor: theme.colors.accentSurface,
  },
  label: {
    color: theme.colors.mutedText,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "700",
    textAlign: "center",
  },
  activeLabel: { color: theme.colors.headingAccent, fontWeight: "900" },
});
