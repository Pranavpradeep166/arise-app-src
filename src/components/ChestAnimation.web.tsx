// Web version of the treasure chest animation, drawn as SVG by lottie-web's light player (no eval).
import { createElement, useEffect, useRef } from 'react';

const data = require('../../assets/treasure.json');

export function ChestAnimation({ open, size = 140 }: { open: boolean; size?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const anim = useRef<{ play: () => void; goToAndStop: (f: number, isFrame: boolean) => void; destroy: () => void } | null>(null);

  useEffect(() => {
    let dead = false;
    import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (dead || !host.current) return;
      anim.current = lottie.loadAnimation({
        container: host.current,
        renderer: 'svg',
        loop: false,
        autoplay: false,
        animationData: data,
      });
      anim.current.goToAndStop(0, true);
    });
    return () => {
      dead = true;
      anim.current?.destroy();
      anim.current = null;
    };
  }, []);

  useEffect(() => {
    if (open) anim.current?.play();
    else anim.current?.goToAndStop(0, true);
  }, [open]);

  return createElement('div', { ref: host, 'aria-hidden': true, style: { width: size, height: size } });
}
