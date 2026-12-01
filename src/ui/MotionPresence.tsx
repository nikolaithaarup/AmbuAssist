import {
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  Platform,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useReducedMotionPreference } from "./motion";

type MotionPresenceProps = PropsWithChildren<{
  visible: boolean;
  enterDelayMs?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

export function MotionPresence({
  visible,
  enterDelayMs = 0,
  style,
  testID,
  children,
}: MotionPresenceProps) {
  const reducedMotion = useReducedMotionPreference(true);
  const [mounted, setMounted] = useState(visible);
  const mountedRef = useRef(visible);
  const cachedChildren = useRef<ReactNode>(children);
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(visible ? 0 : 6)).current;
  const animation = useRef<Animated.CompositeAnimation | null>(null);

  if (visible) cachedChildren.current = children;

  useEffect(() => {
    animation.current?.stop();
    let cancelled = false;
    let frame: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (reducedMotion) {
      opacity.setValue(visible ? 1 : 0);
      translateY.setValue(visible ? 0 : 6);
      mountedRef.current = visible;
      setMounted(visible);
      return;
    }

    if (visible) {
      const enter = () => {
        if (cancelled) return;
        // Only a genuinely new mount starts offscreen. Reopening an
        // exiting panel continues from its current presentation values.
        if (!mountedRef.current) {
          opacity.setValue(0);
          translateY.setValue(6);
          mountedRef.current = true;
          setMounted(true);
        }
        frame = requestAnimationFrame(() => {
          if (cancelled) return;
          animation.current = Animated.parallel([
            Animated.timing(opacity, {
              toValue: 1,
              duration: 180,
              easing: Easing.bezier(0.23, 1, 0.32, 1),
              useNativeDriver: Platform.OS !== "web",
              isInteraction: false,
            }),
            Animated.timing(translateY, {
              toValue: 0,
              duration: 200,
              easing: Easing.bezier(0.23, 1, 0.32, 1),
              useNativeDriver: Platform.OS !== "web",
              isInteraction: false,
            }),
          ]);
          animation.current.start();
        });
      };
      if (mountedRef.current || enterDelayMs <= 0) enter();
      else timer = setTimeout(enter, enterDelayMs);
    } else if (mountedRef.current) {
      animation.current = Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 120,
          easing: Easing.bezier(0.23, 1, 0.32, 1),
          useNativeDriver: Platform.OS !== "web",
          isInteraction: false,
        }),
        Animated.timing(translateY, {
          toValue: 6,
          duration: 140,
          easing: Easing.bezier(0.23, 1, 0.32, 1),
          useNativeDriver: Platform.OS !== "web",
          isInteraction: false,
        }),
      ]);
      animation.current.start(({ finished }) => {
        if (finished && !cancelled) {
          mountedRef.current = false;
          setMounted(false);
        }
      });
    }

    return () => {
      cancelled = true;
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (timer !== undefined) clearTimeout(timer);
      animation.current?.stop();
    };
  }, [enterDelayMs, opacity, reducedMotion, translateY, visible]);

  if (!mounted) return null;

  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      style={[
        style,
        {
          opacity,
          pointerEvents: visible ? "auto" : "none",
          transform: [{ translateY }],
        },
      ]}
    >
      {cachedChildren.current}
    </Animated.View>
  );
}
