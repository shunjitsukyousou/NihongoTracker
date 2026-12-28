import { useEffect, useRef, useState, type CSSProperties } from 'react';
import gsap from 'gsap';
import '../../utils/gsapReducedMotion';
import { confetti } from '@tsparticles/confetti';
import AchievementGlyph from '../achievements/AchievementGlyph';
import type { RevealCard } from '../../store/rewardReveal';
import { playAchievement } from '../../utils/sfx';

/** The confetti and the sound of each size. */
const SIZES = {
  small: { particles: 40, sound: 'common' },
  medium: { particles: 70, sound: 'rare' },
  large: { particles: 110, sound: 'epic' },
  huge: { particles: 180, sound: 'legendary' },
} as const;

interface RewardRevealModalProps {
  cards: RevealCard[];
  onClose: () => void;
}

export default function RewardRevealModal({ cards, onClose }: RewardRevealModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showContent, setShowContent] = useState(false);
  const [skipped, setSkipped] = useState(false);

  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const descRef = useRef<HTMLParagraphElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const isFirstCardRef = useRef(true);

  const card = cards[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === cards.length - 1;

  // Fade in the overlay once, not on each card.
  useEffect(() => {
    gsap.fromTo(
      overlayRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 0.3 }
    );
  }, []);

  // Per-card timing: hold the face-down card, flip it, then reveal the text.
  useEffect(() => {
    if (!card) return;

    setIsFlipped(false);
    setShowContent(false);
    setSkipped(false);

    const tl = gsap.timeline({ delay: isFirstCardRef.current ? 0.3 : 0 });
    timelineRef.current = tl;
    isFirstCardRef.current = false;

    const { particles, sound } = SIZES[card.size];
    const isHuge = card.size === 'huge';

    tl.call(() => setIsFlipped(true), [], '+=0.6');
    // Mid-flip (the face becomes visible around halfway through the 0.8s
    // CSS transition): the sound and the confetti.
    tl.call(
      () => {
        playAchievement(sound);
        navigator.vibrate?.(35);

        void confetti({
          disableForReducedMotion: true,
          particleCount: particles,
          spread: isHuge ? 360 : 90,
          startVelocity: isHuge ? 45 : 30,
          origin: { y: 0.42 },
          colors: [card.color, '#ffffff'],
          zIndex: 10000,
        });

        // The biggest size also gets a flash of the whole screen.
        if (isHuge && flashRef.current) {
          gsap.fromTo(
            flashRef.current,
            { opacity: 0.55 },
            { opacity: 0, duration: 0.7, ease: 'power2.out' }
          );
        }
      },
      [],
      '+=0.4'
    );
    // After the flip completes (0.8s CSS transition)
    tl.call(() => setShowContent(true), [], '+=0.6');

    return () => {
      tl.kill();
      if (timelineRef.current === tl) timelineRef.current = null;
    };
  }, [currentIndex, card]);

  // Text intro runs in its own effect so it fires after the elements are
  // actually mounted: animating straight from the timeline callback hit the
  // refs while they were still null, leaving the text stuck at opacity 0.
  useEffect(() => {
    if (!showContent) return;

    const elements = [
      titleRef.current,
      badgeRef.current,
      descRef.current,
      noteRef.current,
    ].filter(Boolean);

    if (elements.length === 0) return;

    if (skipped) {
      gsap.set(elements, { opacity: 1, y: 0 });
      return;
    }

    const tween = gsap.fromTo(
      elements,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.5, stagger: 0.1, ease: 'power2.out' }
    );

    return () => {
      tween.kill();
    };
  }, [showContent, currentIndex, skipped]);

  // Jump to the finished card: no flip, burst, sound, or text intro.
  const skipAnimation = () => {
    timelineRef.current?.kill();
    timelineRef.current = null;
    setSkipped(true);
    setIsFlipped(true);
    setShowContent(true);
  };

  const handlePrevious = () => {
    if (isFirst) return;
    setIsFlipped(false);
    setShowContent(false);
    setCurrentIndex((i) => i - 1);
  };

  const handleNext = () => {
    if (isLast) {
      handleDismiss();
      return;
    }
    // Reset in the same batch as the index so the next card renders face-down
    // from its very first frame.
    setIsFlipped(false);
    setShowContent(false);
    setCurrentIndex((i) => i + 1);
  };

  const handleDismiss = () => {
    gsap.to(overlayRef.current, {
      opacity: 0,
      duration: 0.25,
      onComplete: onClose,
    });
  };

  if (!card) return null;

  /** The color of the card with an alpha value in hexadecimal. */
  const tint = (alpha: string) => `${card.color}${alpha}`;

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-label={card.heading}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{ opacity: 0 }}
      onClick={(e) => {
        if (!showContent) {
          skipAnimation();
          return;
        }
        if (e.target === e.currentTarget) handleDismiss();
      }}
    >
      <div
        ref={flashRef}
        className="pointer-events-none absolute inset-0 bg-white"
        style={{ opacity: 0 }}
      />

      {cards.length > 1 && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 flex gap-2">
          {cards.map((_, i) => (
            <div
              key={i}
              className={`w-2 h-2 rounded-full transition-all duration-300 ${
                i === currentIndex ? 'bg-white scale-125' : 'bg-white/25'
              }`}
            />
          ))}
        </div>
      )}

      <div className="flex flex-col items-center gap-6 px-4 max-w-sm w-full">
        <div className="text-xs font-bold uppercase tracking-widest text-white/70">
          {card.heading}
        </div>

        <div className="achievement-flip-scene w-48 h-48">
          {/* Keyed on the index so advancing mounts a fresh card: reusing the
              node would play the 0.8s flip in reverse, briefly showing the next
              icon before it flipped away again. */}
          <div
            key={currentIndex}
            className={`achievement-flip-card ${isFlipped ? 'flipped' : ''} ${
              skipped ? 'achievement-flip-card-instant' : ''
            }`}
          >
            {/* Front: unrevealed ? card */}
            <div className="achievement-flip-front surface-muted flex items-center justify-center">
              <span className="text-7xl font-black text-base-content/20">
                ?
              </span>
            </div>

            <div
              className={`achievement-flip-back rounded-2xl border bg-base-100 flex items-center justify-center ${
                isFlipped ? 'achievement-glow' : ''
              }`}
              style={
                {
                  borderColor: tint('66'),
                  '--rarity-glow': tint('59'),
                } as CSSProperties
              }
            >
              <AchievementGlyph slug={card.icon} pixels={96} color={card.color} />
            </div>
          </div>
        </div>

        {showContent && (
          <div className="text-center flex flex-col gap-2">
            <h2
              ref={titleRef}
              className="text-2xl font-extrabold text-white"
              style={{ opacity: 0 }}
            >
              {card.name}
            </h2>

            {card.badge && (
              <span
                ref={badgeRef}
                className="self-center text-sm font-bold px-3 py-1 rounded-full border tabular-nums"
                style={{
                  borderColor: tint('40'),
                  background: tint('1a'),
                  color: card.color,
                  opacity: 0,
                }}
              >
                {card.badge}
              </span>
            )}

            <p
              ref={descRef}
              className="text-sm text-white/70 mt-1 max-w-xs"
              style={{ opacity: 0 }}
            >
              {card.description}
            </p>

            {card.note && (
              <div ref={noteRef} className="text-sm text-white/70 tabular-nums" style={{ opacity: 0 }}>
                {card.note}
              </div>
            )}
          </div>
        )}

        <div className="flex gap-3 mt-2">
          {!isFirst && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handlePrevious();
              }}
              className="btn btn-ghost btn-sm text-white/60 hover:text-white"
            >
              Previous
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            className="btn btn-primary btn-sm px-6"
          >
            {isLast
              ? 'Close'
              : `Next (${currentIndex + 1}/${cards.length})`}
          </button>
          {!isLast && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDismiss();
              }}
              className="btn btn-ghost btn-sm text-white/60 hover:text-white"
            >
              Skip all
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
