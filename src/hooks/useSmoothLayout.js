import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, LayoutAnimation } from 'react-native';

// Banners fade in/out and the content below slides instead of jumping.
// LayoutAnimation is run by the native layout engine: at worst a change is not
// animated, it can never leave a half-drawn element on screen.
const SMOOTH = LayoutAnimation.create(260, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity);

// Animates the next layout commit whenever `key` changes (e.g. the set of visible
// banners). Skipped when the system "reduce motion" setting is on.
export function useSmoothLayout(key) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const prevKey = useRef(key);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  // Must run before the commit it animates, hence during render (configureNext only
  // stores the config for the next layout pass; calling it twice is harmless).
  if (prevKey.current !== key) {
    prevKey.current = key;
    if (!reduceMotion) LayoutAnimation.configureNext(SMOOTH);
  }
}
