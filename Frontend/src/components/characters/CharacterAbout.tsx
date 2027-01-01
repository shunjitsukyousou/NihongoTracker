import type { ReactNode } from 'react';
import type { IVnCharacter } from '../../types';
import { textLang } from '../../utils/mediaTitle';
import { getLocale } from '../../utils/timezone';
import CharacterPageButton from '../notes/CharacterPageButton';
import PinCharacter from './PinCharacter';

const ROLE_LABELS = {
  main: 'Protagonist',
  primary: 'Main character',
  side: 'Side character',
  appears: 'Appears',
};

const SPOILER_PATTERN = /\[spoiler\]([\s\S]*?)\[\/spoiler\]/gi;

/** Renders the text of a source. Spoiler parts use the shared click-to-reveal `.spoiler` style. */
function SourceText({ text, revealed }: { text: string; revealed: boolean }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(SPOILER_PATTERN)) {
    const index = match.index ?? 0;
    parts.push(text.slice(last, index));
    parts.push(
      <span key={index} className={revealed ? 'spoiler revealed' : 'spoiler'}>
        {match[1]}
      </span>
    );
    last = index + match[0].length;
  }
  parts.push(text.slice(last));
  return <p className="whitespace-pre-line text-sm leading-relaxed">{parts}</p>;
}

interface CharacterAboutProps {
  character: IVnCharacter;
  title: { type: string; mediaId: string; language?: string | null };
  showSpoilers: boolean;
  blurAdult: boolean;
}

/** What the source says about a character, with the button that pins it to the profile. */
export default function CharacterAbout({ character, title, showSpoilers, blurAdult }: CharacterAboutProps) {
  const facts: Array<[string, string]> = [];
  if (character.age) facts.push(['Age', String(character.age)]);
  if (character.height) facts.push(['Height', `${character.height} cm`]);
  if (character.birthMonth && character.birthDay) {
    facts.push([
      'Birthday',
      new Date(2000, character.birthMonth - 1, character.birthDay).toLocaleDateString(
        getLocale(),
        { month: 'long', day: 'numeric' }
      ),
    ]);
  }
  if (character.bloodType) facts.push(['Blood type', character.bloodType]);

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row">
        {character.image && (
          <img
            src={character.image}
            alt=""
            className={`w-32 self-center rounded-box object-cover sm:self-start ${
              blurAdult && character.isAdultImage ? 'blur-md' : ''
            }`}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {character.original && (
            <p className="text-base-content/70" lang={textLang(character.original, title.language)}>
              {character.original}
            </p>
          )}
          <span className="badge badge-outline badge-sm">
            {ROLE_LABELS[character.role]}
          </span>
          {facts.length > 0 && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              {facts.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-base-content/70">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="flex flex-wrap gap-2">
            <PinCharacter title={title} characterId={character.characterId} />
            <CharacterPageButton title={title} characterId={character.characterId} />
          </div>
        </div>
      </div>

      {character.description && (
        <SourceText text={character.description} revealed={showSpoilers} />
      )}
    </>
  );
}
