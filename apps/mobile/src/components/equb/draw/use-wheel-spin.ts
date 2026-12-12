import { useCallback, useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import { SPIN_MS } from "./types";

// Rotation (in degrees) that lands the wheel's pointer on `index`, spinning a
// few full turns first - the same maths as the web wheel.
function landingRotation(index: number, count: number, from: number, jitter: boolean) {
  const segDeg = 360 / count;
  const offset = jitter ? (Math.random() - 0.5) * segDeg * 0.6 : 0;
  const target = (360 - (index * segDeg + segDeg / 2) + offset + 360) % 360;
  const delta = (((target - from) % 360) + 360) % 360;
  return { target, final: from + (5 + Math.floor(Math.random() * 3)) * 360 + delta };
}

export function useWheelSpin() {
  const rotation = useRef(new Animated.Value(0)).current;
  const current = useRef(0);
  const reduceMotion = useRef(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      reduceMotion.current = enabled;
    });
    return () => rotation.stopAnimation();
  }, [rotation]);

  const spinTo = useCallback(
    (index: number, count: number, onDone: () => void) => {
      if (count <= 1) {
        onDone();
        return;
      }
      const { target, final } = landingRotation(index, count, current.current, true);
      if (reduceMotion.current) {
        current.current = target;
        rotation.setValue(target);
        onDone();
        return;
      }
      Animated.timing(rotation, {
        toValue: final,
        duration: SPIN_MS,
        easing: Easing.out(Easing.poly(5)),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        current.current = final;
        onDone();
      });
    },
    [rotation],
  );

  const reset = useCallback(() => {
    rotation.stopAnimation();
    current.current = 0;
    rotation.setValue(0);
  }, [rotation]);

  return { rotation, spinTo, reset };
}
