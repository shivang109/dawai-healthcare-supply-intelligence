import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, RotateCcw } from 'lucide-react';
import { UserAccount } from '../types/dawai';
import {
  Pharmacy3DCanvas,
  Auth3DStage,
  ProjectedScreenRect,
} from './auth3d/Pharmacy3DCanvas';
import { CounterScreenOverlay } from './auth3d/CounterScreenOverlay';

const INTRO_SESSION_KEY = 'dawai_3d_store_intro_seen_v1';

interface AuthExperienceProps {
  onAuthenticated: (user: UserAccount) => void;
}

/**
 * DAWAI Fully Animated 3D Medical Store Authentication Experience.
 * Renders a living Three.js pharmacy store from exterior shutter opening through
 * interior lighting activation, continuous shopkeeper movement, and a physical
 * counter-integrated digital display hosting Login & Signup.
 */
export const AuthExperience: React.FC<AuthExperienceProps> = ({ onAuthenticated }) => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) {
        setSkipToReady(true);
        setStage('ready');
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [skipToReady, setSkipToReady] = useState<boolean>(() => {
    try {
      if (prefersReducedMotion) return true;
      return sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [stage, setStage] = useState<Auth3DStage>(skipToReady ? 'ready' : 'exterior');
  const [replayToken, setReplayToken] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);

  // Imperative DOM ref updated directly from Three.js screen projection (60fps, zero React re-renders)
  const projectedAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (stage === 'ready') {
      try {
        sessionStorage.setItem(INTRO_SESSION_KEY, '1');
      } catch {
        // ignore
      }
    }
  }, [stage]);

  const handleProjectCounterRect = useCallback((rect: ProjectedScreenRect) => {
    const el = projectedAnchorRef.current;
    if (!el) return;

    if (!rect.visible) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Lock smoothly to the physical 3D counter monitor's exact center & width,
    // clamping dynamically to viewport height so inputs stay legible and touch-friendly on all displays
    const targetWidth = Math.max(
      300,
      Math.min(448, Math.max(rect.width * 1.02, Math.min(vw - 24, 396)))
    );
    const clampedX = Math.max(
      targetWidth / 2 + 12,
      Math.min(vw - targetWidth / 2 - 12, rect.centerX)
    );
    const estimatedHalfH = Math.min(vh * 0.41, Math.max(170, (el.offsetHeight || 440) * 0.5));
    const topSafe = Math.min(vh * 0.5, estimatedHalfH + 56);
    const bottomSafe = Math.max(topSafe, vh - estimatedHalfH - 12);
    const clampedY = Math.max(topSafe, Math.min(bottomSafe, rect.centerY));

    el.style.opacity = '1';
    el.style.pointerEvents = 'auto';
    el.style.width = `${targetWidth}px`;
    el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -50%)`;
  }, []);

  const handleSkipIntro = () => {
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setSkipToReady(true);
    setStage('ready');
  };

  const handleReplay = () => {
    setSkipToReady(false);
    setStage('exterior');
    setReplayToken((n) => n + 1);
  };

  const stageCaption =
    stage === 'exterior'
      ? 'DAWAI Medical Store · Morning Opening'
      : stage === 'opening'
      ? 'Opening Shutter · Illuminating Dispensary'
      : stage === 'entering'
      ? 'Entering Connected Pharmacy Network'
      : stage === 'activating'
      ? 'Activating Counter Display'
      : 'DAWAI Pharmacy Counter · Ready';

  const stageIndex =
    stage === 'exterior'
      ? 1
      : stage === 'opening'
      ? 2
      : stage === 'entering'
      ? 3
      : 4;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#131D15] text-[#171717]">
      {/* Live 3D Three.js Animated Medical Store Canvas (or Graceful Fallback if WebGL unavailable) */}
      {!webglFailed ? (
        <Pharmacy3DCanvas
          replayToken={replayToken}
          skipToReady={skipToReady}
          reducedMotion={prefersReducedMotion}
          onStageChange={setStage}
          onProjectCounterRect={handleProjectCounterRect}
          onWebGLUnavailable={() => {
            setWebglFailed(true);
            setStage('ready');
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-gradient-to-b from-[#DCE7DE] via-[#EDF4EB] to-[#CBD8CE]" />
      )}

      {/* Minimal Top Bar HUD (No backdrop-blur over WebGL, zero occlusion of 3D center) */}
      <div className="fixed top-4 inset-x-4 sm:top-5 sm:inset-x-6 z-30 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto px-3.5 py-2 rounded-lg bg-[#171717]/85 border border-white/15 text-white flex items-center gap-2.5 min-w-0">
          <span className="font-display text-xs font-extrabold tracking-[0.14em] shrink-0">DAWAI</span>
          <span className="text-white/35 shrink-0" aria-hidden="true">·</span>
          <span className="text-[11px] text-[#CFE6CC] truncate">{stageCaption}</span>
          {stage !== 'ready' && (
            <span className="hidden md:inline-flex items-center gap-1 ml-1.5" aria-hidden="true">
              {[1, 2, 3, 4].map((step) => (
                <span
                  key={step}
                  className={`h-1.5 rounded-full transition-all ${
                    step <= stageIndex ? 'w-3.5 bg-[#007FFF]' : 'w-1.5 bg-white/25'
                  }`}
                />
              ))}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {stage !== 'ready' ? (
            <button
              type="button"
              onClick={handleSkipIntro}
              className="h-9 px-3.5 rounded-lg bg-[#171717]/85 hover:bg-[#171717] text-white text-xs font-semibold border border-white/20 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Skip Intro</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleReplay}
              className="h-9 px-3.5 rounded-lg bg-[#FFFFFF]/92 hover:bg-white text-[#171717] text-xs font-semibold border border-[#CFDAD0] shadow-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#4F7942]" aria-hidden="true" />
              <span>Replay 3D Opening</span>
            </button>
          )}
        </div>
      </div>

      {/* Physical 3D Counter-Projected Authentication Screen Container */}
      <div
        ref={projectedAnchorRef}
        className="fixed top-0 left-0 z-20 will-change-transform"
        style={
          webglFailed
            ? {
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                width: 'min(92vw, 440px)',
                opacity: 1,
                pointerEvents: 'auto',
              }
            : {
                opacity: 0,
                pointerEvents: 'none',
              }
        }
      >
        <CounterScreenOverlay stage={stage} onAuthenticated={onAuthenticated} />
      </div>
    </div>
  );
};
