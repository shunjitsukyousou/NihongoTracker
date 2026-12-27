import type { ReactNode } from 'react';
import type { IVnCharacter } from '../../types';
import { textLang } from '../../utils/mediaTitle';

interface CharacterCardProps {
  character: IVnCharacter;
  language?: string | null;
  blurAdult: boolean;
  onOpen: () => void;
  /** Badges over the image. */
  badges?: ReactNode;
  /** A line below the name. */
  children?: ReactNode;
}

/** The image and the name of a character, which opens its details. */
export default function CharacterCard({ character, language, blurAdult, onOpen, badges, children }: CharacterCardProps) {
  return (
    <button type="button" className="group flex w-full flex-col gap-2 text-left" onClick={onOpen}>
      <div className="relative aspect-3/4 w-full overflow-hidden rounded-box bg-base-300">
        {character.image ? (
          <img
            src={character.image}
            alt=""
            loading="lazy"
            className={`size-full object-cover object-top transition-transform group-hover:scale-105 ${
              blurAdult && character.isAdultImage ? 'blur-md' : ''
            }`}
          />
        ) : (
          <div className="flex size-full items-center justify-center text-3xl text-base-content/70">
            {character.name.slice(0, 1)}
          </div>
        )}
        {badges}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{character.name}</p>
        {character.original && (
          <p className="truncate text-xs text-base-content/70" lang={textLang(character.original, language)}>
            {character.original}
          </p>
        )}
        {children}
      </div>
    </button>
  );
}
