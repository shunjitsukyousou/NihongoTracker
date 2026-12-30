import { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import MathText from '../../components/ui/MathText';
import { fileUrl, splitFiles } from '../cardFiles';
import Figure from './Figure';

/** The audio that plays now, because two at once cannot be understood. */
let playing: HTMLAudioElement | null = null;

const MISSING = 'text-sm text-base-content/70';

function Sound({ url, isAsked, isSmall }: { url: string; isAsked: boolean; isSmall: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [isMissing, setIsMissing] = useState(false);

  const play = () => {
    const audio = ref.current;
    if (!audio) return;
    if (playing !== audio) playing?.pause();
    playing = audio;
    audio.currentTime = 0;
    // The browser can refuse a sound before the first press on the page. The button still plays it.
    audio.play().catch(() => {});
  };

  useEffect(() => {
    const audio = ref.current;
    if (!isAsked) return undefined;
    play();
    return () => audio?.pause();
  }, [isAsked]);

  if (isMissing) return <span className={MISSING}>{isSmall ? 'Audio missing' : 'This computer does not have the audio. Edit the quiz to add it.'}</span>;
  return (
    <>
      <audio ref={ref} src={url} preload={isAsked ? 'auto' : 'none'} onError={() => setIsMissing(true)} />
      <Button
        size="sm"
        shape={isSmall ? 'square' : undefined}
        appearance={isSmall ? 'ghost' : undefined}
        aria-label="Play the audio"
        // The focus stays in the field of the answer.
        onMouseDown={(event) => event.preventDefault()}
        onClick={play}
      >
        <Volume2 className="h-4 w-4" />
        {!isSmall && 'Play'}
      </Button>
    </>
  );
}

function Picture({ url, isSmall }: { url: string; isSmall: boolean }) {
  const [isMissing, setIsMissing] = useState(false);
  if (isMissing) return <span className={MISSING}>{isSmall ? 'Image missing' : 'The image is missing. Edit the quiz to add it.'}</span>;
  // The height is fixed, so an image that loads late does not move the chat. The name of the file can
  // have the answer, so the text for a screen reader does not say it.
  return (
    <img
      src={url}
      alt="On the card"
      className={isSmall ? 'h-12 max-w-32 object-contain' : 'h-56 max-w-full object-contain object-left'}
      onError={() => setIsMissing(true)}
    />
  );
}

interface CardContentProps {
  /** The question or the note of a card. */
  text: string;
  deckId: string;
  lang?: string;
  /** The size of the text. */
  className?: string;
  /** Small files, for a list. */
  isSmall?: boolean;
  /** The question on the screen plays its audio by itself. */
  isAsked?: boolean;
}

/** A text of a card with its images and its audio. */
export default function CardContent({ text, deckId, lang, className, isSmall = false, isAsked = false }: CardContentProps) {
  const { text: words, files, figures } = splitFiles(text);
  const firstSound = files.findIndex(({ kind }) => kind === 'sound');
  const shown = words && <span className={className} lang={lang}><MathText text={words} /></span>;
  if (!files.length && !figures.length) return shown;
  return (
    <span className={isSmall ? 'inline-flex flex-wrap items-center gap-2 align-middle' : 'flex flex-col items-start gap-3'}>
      {shown}
      {figures.map((spec) => <Figure key={spec} spec={spec} isSmall={isSmall} />)}
      {files.map(({ kind, name }, index) =>
        kind === 'image' ? (
          <Picture key={index} url={fileUrl(deckId, name)} isSmall={isSmall} />
        ) : (
          <Sound key={index} url={fileUrl(deckId, name)} isSmall={isSmall} isAsked={isAsked && index === firstSound} />
        ),
      )}
    </span>
  );
}
