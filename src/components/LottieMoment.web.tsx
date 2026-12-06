// Web version: lottie-web's light SVG player loads /lottie/<name>.json (cached by the service worker).
import { createElement, useEffect, useRef } from 'react';
import { StyleProp, StyleSheet, ViewStyle } from 'react-native';

export type MomentName = 'levelup' | 'badge' | 'record';
const url = (name: MomentName) => `/lottie/${name}.json`;

export function LottieMoment({ name, style, fit = 'cover' }: { name: MomentName; style?: StyleProp<ViewStyle>; fit?: 'cover' | 'contain' }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dead = false;
    let anim: { destroy: () => void } | null = null;
    import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (dead || !host.current) return;
      anim = lottie.loadAnimation({
        container: host.current,
        renderer: 'svg',
        loop: false,
        autoplay: true,
        path: url(name),
        rendererSettings: { preserveAspectRatio: fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet' },
      });
    });
    return () => {
      dead = true;
      anim?.destroy();
    };
  }, [name, fit]);
  return createElement('div', { ref: host, 'aria-hidden': true, style: { pointerEvents: 'none', ...(StyleSheet.flatten(style) as object) } });
}

/** Fetches the files once in the background, so the first level-up plays without waiting. */
export function preloadMoments(names: MomentName[] = ['levelup', 'badge', 'record']) {
  const go = () => names.forEach((n) => fetch(url(n)).catch(() => {}));
  const w = window as unknown as { requestIdleCallback?: (cb: () => void) => void };
  if (w.requestIdleCallback) w.requestIdleCallback(go);
  else setTimeout(go, 5000);
}
