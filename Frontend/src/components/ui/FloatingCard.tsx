import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const EDGE = 8;

interface FloatingCardProps {
  anchor: HTMLElement;
  width: number;
  /** The card takes its place again when this changes, because its height can change too. */
  content: unknown;
  /** The name of a card with controls. A card without it is a tooltip. */
  label?: string;
  onClose: () => void;
  onEnter: () => void;
  onLeave: () => void;
  children: ReactNode;
}

/** A preview below its anchor, or above it when it does not fit. */
export default function FloatingCard({ anchor, width, content, label, onClose, onEnter, onLeave, children }: FloatingCardProps) {
  const box = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });

  useLayoutEffect(() => {
    const place = anchor.getClientRects()[0];
    const height = box.current?.offsetHeight ?? 0;
    if (!place) return;
    const below = place.bottom + EDGE;
    const fits = below + height <= window.innerHeight - EDGE;
    setStyle({
      left: Math.max(EDGE, Math.min(place.left, window.innerWidth - width - EDGE)),
      top: fits ? below : Math.max(EDGE, place.top - height - EDGE),
    });
  }, [anchor, width, content]);

  const closeNow = useRef(onClose);
  useEffect(() => {
    closeNow.current = onClose;
  });
  useEffect(() => {
    const close = () => closeNow.current();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // The first Escape closes only the preview, and not the dialog below it.
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const onPress = (event: PointerEvent) => {
      const pressed = event.target as Node;
      if (!box.current?.contains(pressed) && !anchor.contains(pressed)) close();
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPress);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPress);
    };
  }, [anchor]);

  return createPortal(
    <div
      ref={box}
      role={label ? 'group' : 'tooltip'}
      aria-label={label}
      className="surface-raised fixed z-50 space-y-2 p-3 text-left text-sm font-normal text-base-content"
      style={{ ...style, width, maxWidth: `calc(100vw - ${EDGE * 2}px)` }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </div>,
    // A dialog is in the top layer, so its preview must be in it too.
    anchor.closest('dialog') ?? document.body,
  );
}
