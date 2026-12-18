import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import '../utils/gsapReducedMotion';
import { confetti } from '@tsparticles/confetti';
import { Volume2, VolumeX, Flame } from 'lucide-react';
import { ILogCelebration } from '../types';
import LevelUpAnimation from './LevelUpAnimation';
import { haptic } from '../native/haptics';
import { isNativeApp } from '../utils/nativeRuntime';
import { useTranslation } from 'react-i18next';
import {
  playLogSuccess,
  playXpTick,
  playLevelUp,
  isSfxMuted,
  toggleSfx,
} from '../utils/sfx';

type Step = 'xp' | 'levelup';

interface LogCelebrationProps {
  celebration: ILogCelebration;
  onClose: () => void;
}

export default function LogCelebration({
  celebration,
  onClose,
}: LogCelebrationProps) {
  const { t } = useTranslation(['logs', 'common']);
  const { xpGained, streak, levelUp, xp } = celebration;

  const [step, setStep] = useState<Step>('xp');
  const [muted, setMuted] = useState(isSfxMuted);

  const overlayRef = useRef<HTMLDivElement>(null);
  const checkRef = useRef<HTMLDivElement>(null);
  const gainedRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const progressRef = useRef<HTMLProgressElement>(null);
  const streakRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);

  const steps = useMemo<Step[]>(() => {
    const s: Step[] = ['xp'];
    if (levelUp) s.push('levelup');
    return s;
  }, [levelUp]);

  const isLastStep = steps.indexOf(step) === steps.length - 1;

  const handleClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    gsap.to(overlayRef.current, {
      opacity: 0,
      duration: 0.25,
      onComplete: onClose,
    });
  };

  const handleAdvance = () => {
    const idx = steps.indexOf(step);
    if (idx >= steps.length - 1) {
      handleClose();
    } else {
      setStep(steps[idx + 1]);
    }
  };

  // Overlay fade-in once.
  useEffect(() => {
    gsap.fromTo(
      overlayRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 0.25 }
    );
  }, []);

  // ── Step 1: success pop + XP roll-up ────────────────────────────────────
  useEffect(() => {
    if (step !== 'xp') return;

    playLogSuccess();
    if (isNativeApp()) haptic('success');
    else navigator.vibrate?.(30);

    // Small burst from the center where the check pops.
    void confetti({
      disableForReducedMotion: true,
      particleCount: 45,
      spread: 75,
      startVelocity: 28,
      origin: { y: 0.45 },
      zIndex: 10000,
    });

    const tl = gsap.timeline();

    tl.fromTo(
      checkRef.current,
      { scale: 0, rotation: -30 },
      { scale: 1, rotation: 0, duration: 0.55, ease: 'back.out(2.2)' }
    ).fromTo(
      gainedRef.current,
      { opacity: 0, y: 16, scale: 0.85 },
      { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: 'power2.out' },
      '-=0.2'
    );

    // XP counter + level progress roll-up.
    const startXp = Math.max(0, xp.current - xpGained);
    const totalForLevel = Math.max(1, xp.toNextLevel - xp.toCurrentLevel);
    const clampPct = (value: number) =>
      Math.max(
        0,
        Math.min(100, ((value - xp.toCurrentLevel) / totalForLevel) * 100)
      );

    const counterData = { xp: startXp };
    tl.to(
      counterData,
      {
        xp: xp.current,
        duration: 1.2,
        ease: 'power2.out',
        onUpdate: () => {
          if (counterRef.current) {
            counterRef.current.textContent = Math.floor(
              counterData.xp
            ).toLocaleString();
          }
          if (progressRef.current) {
            progressRef.current.value = clampPct(counterData.xp);
          }
          playXpTick();
        },
      },
      '-=0.1'
    );

    if (streak > 0) {
      tl.fromTo(
        streakRef.current,
        { opacity: 0, scale: 0.5 },
        { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(2.5)' },
        '-=0.5'
      );
    }

    return () => {
      tl.kill();
    };
    // Restarting on payload change is intended: batched logs keep the counter
    // climbing toward the newest total.
  }, [step, xp, xpGained, streak]);

  // ── Step 2: level up fanfare (LevelUpAnimation brings its own confetti) ─
  useEffect(() => {
    if (step !== 'levelup') return;
    playLevelUp();
    navigator.vibrate?.([40, 60, 40]);
  }, [step]);

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{ opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleAdvance();
      }}
    >
      <button
        onClick={() => setMuted(toggleSfx())}
        className="btn btn-ghost btn-sm btn-circle absolute top-4 right-4 text-white/60 hover:text-white"
        aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
      >
        {muted ? (
          <VolumeX className="w-5 h-5" />
        ) : (
          <Volume2 className="w-5 h-5" />
        )}
      </button>

      {steps.length > 1 && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 flex gap-2">
          {steps.map((s) => (
            <div
              key={s}
              className={`w-2 h-2 rounded-full transition-all duration-300 ${
                s === step ? 'bg-white scale-125' : 'bg-white/25'
              }`}
            />
          ))}
        </div>
      )}

      <div className="flex flex-col items-center gap-5 px-4 max-w-md w-full text-center">
        {step === 'xp' && (
          <>
            <div
              ref={checkRef}
              className="w-20 h-20 rounded-full bg-success flex items-center justify-center shadow-lg shadow-success/40"
              style={{ transform: 'scale(0)' }}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-11 h-11 text-success-content"
                fill="none"
                stroke="currentColor"
                strokeWidth={3.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>

            <div ref={gainedRef} style={{ opacity: 0 }}>
              <div className="text-3xl font-extrabold text-success">
                +{xpGained.toLocaleString()} XP
              </div>
              <div className="text-sm text-white/60 mt-1">
                {t('celebration.success')}
              </div>
            </div>

            <div className="w-full max-w-sm">
              <div className="flex items-baseline justify-center gap-2">
                <span
                  ref={counterRef}
                  className="text-5xl font-extrabold text-white tabular-nums"
                >
                  {Math.max(0, xp.current - xpGained).toLocaleString()}
                </span>
                <span className="text-2xl font-light text-white/50">XP</span>
              </div>
              <div className="flex justify-between text-xs font-medium text-white/60 mt-4 mb-1">
                <span>Level {xp.level}</span>
                <span>
                  {xp.current.toLocaleString()} /{' '}
                  {xp.toNextLevel.toLocaleString()} XP
                </span>
              </div>
              <progress
                ref={progressRef}
                className="progress progress-success w-full h-3"
                value={Math.max(
                  0,
                  Math.min(
                    100,
                    ((xp.current - xpGained - xp.toCurrentLevel) /
                      Math.max(1, xp.toNextLevel - xp.toCurrentLevel)) *
                      100
                  )
                )}
                max={100}
              />
            </div>

            {streak > 0 && (
              <div
                ref={streakRef}
                className="flex items-center gap-1.5 rounded-full bg-warning/15 border border-warning/30 px-4 py-1.5 text-warning font-bold"
                style={{ opacity: 0 }}
              >
                <Flame className="w-5 h-5 fill-warning text-warning" />
                {streak} day{streak === 1 ? '' : 's'} streak
              </div>
            )}
          </>
        )}

        {step === 'levelup' && levelUp && (
          <LevelUpAnimation
            initialLevel={levelUp.from}
            finalLevel={levelUp.to}
            xpCurrentLevel={xp.toCurrentLevel}
            xpNextLevel={xp.toNextLevel}
            finalXp={xp.current}
          />
        )}

        <button
          onClick={handleAdvance}
          className="btn btn-primary btn-sm px-8 mt-2"
        >
          {isLastStep ? 'Awesome!' : 'Next'}
        </button>
      </div>
    </div>
  );
}
