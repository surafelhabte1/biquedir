import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";

const HIDDEN_SCALE = 0.94;

// A smooth scale-in for Paper dialogs, eased alongside the fade Paper already runs.
export function useDialogPop(visible: boolean) {
  const scale = useRef(new Animated.Value(visible ? 1 : HIDDEN_SCALE)).current;

  useEffect(() => {
    if (visible) scale.setValue(HIDDEN_SCALE);
    const animation = Animated.timing(scale, {
      toValue: visible ? 1 : HIDDEN_SCALE,
      duration: visible ? 240 : 180,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [visible, scale]);

  return { transform: [{ scale }] };
}
