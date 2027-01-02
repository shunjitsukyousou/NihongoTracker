import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getMakerPreviewFn } from '../../api/makersApi';
import type { IFavoriteMaker } from '../../types';
import { makerPath } from '../../utils/makers';
import FloatingCard from '../ui/FloatingCard';
import Spinner from '../ui/Spinner';
import MakerCard from './MakerCard';

const OPEN_MS = 200;
/** The pointer has this time to reach the preview. */
const CLOSE_MS = 200;
const WIDTH = 352;

interface MakerLinkProps {
  makerId: string;
  name: string;
  lang?: string;
  className?: string;
  /** A favorite has all that the preview shows, so it needs no request. */
  favorite?: IFavoriteMaker;
  children: ReactNode;
}

/** A link to the page of a person or a studio. It shows a preview under the pointer, or after a tap. */
export default function MakerLink({ makerId, name, lang, className, favorite, children }: MakerLinkProps) {
  const anchor = useRef<HTMLAnchorElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const pointer = useRef('mouse');
  const [isOpen, setIsOpen] = useState(false);
  const [isTapped, setIsTapped] = useState(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const later = (open: boolean) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setIsOpen(open), open ? OPEN_MS : CLOSE_MS);
  };
  const close = () => {
    window.clearTimeout(timer.current);
    setIsOpen(false);
    setIsTapped(false);
  };
  const onClick = (event: MouseEvent) => {
    if (pointer.current === 'mouse') return close();
    event.preventDefault();
    window.clearTimeout(timer.current);
    setIsTapped(true);
    setIsOpen(true);
  };
  const ofMouse = (open: boolean) => (event: PointerEvent) => event.pointerType === 'mouse' && later(open);
  return (
    <>
      <Link
        ref={anchor}
        to={makerPath(makerId)}
        lang={lang}
        className={className}
        onClick={onClick}
        onPointerDown={(event) => {
          pointer.current = event.pointerType;
        }}
        onPointerEnter={ofMouse(true)}
        onPointerLeave={ofMouse(false)}
        onKeyDown={() => {
          pointer.current = 'mouse';
        }}
      >
        {children}
      </Link>
      {isOpen && anchor.current && (
        <Preview
          makerId={makerId}
          name={name}
          favorite={favorite}
          anchor={anchor.current}
          onClose={close}
          onEnter={() => window.clearTimeout(timer.current)}
          onLeave={() => !isTapped && later(false)}
        />
      )}
    </>
  );
}

function Preview({ makerId, name, favorite, ...place }: {
  makerId: string;
  name: string;
  favorite?: IFavoriteMaker;
  anchor: HTMLElement;
  onClose: () => void;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const { data, isError } = useQuery({
    queryKey: ['makerPreview', makerId],
    queryFn: () => getMakerPreviewFn(makerId),
    enabled: !favorite,
    staleTime: 10 * 60_000,
    retry: false,
    meta: { silentError: true },
  });
  const maker = favorite ?? data;
  return (
    <FloatingCard width={WIDTH} content={maker ?? isError} label={name} {...place}>
      {maker ? <MakerCard maker={maker} note={favorite?.note} onClose={place.onClose} /> : isError ? <p>The preview did not load.</p> : <Spinner size="sm" />}
    </FloatingCard>
  );
}
