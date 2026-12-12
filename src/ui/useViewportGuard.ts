import { useEffect, useState } from 'react';

export interface ViewportState {
  width: number;
  height: number;
  isMobile: boolean;
  isPortraitBlocked: boolean;
}

function detectMobilePortrait(): ViewportState {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720, isMobile: false, isPortraitBlocked: false };
  }

  const vv = window.visualViewport;
  const width = Math.round(vv?.width ?? window.innerWidth);
  const height = Math.round(vv?.height ?? window.innerHeight);

  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  const isPortrait = height > width;

  return {
    width,
    height,
    isMobile: isTouchDevice,
    isPortraitBlocked: isTouchDevice && isPortrait,
  };
}

/**
 * 追蹤瀏覽器可視範圍尺寸，並在行動裝置處於直向時回傳 isPortraitBlocked = true。
 */
export function useViewportGuard(): ViewportState {
  const [state, setState] = useState<ViewportState>(() => detectMobilePortrait());

  useEffect(() => {
    const update = () => setState(detectMobilePortrait());
    update();

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  return state;
}
