import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { IHeardCharacter, ICharacterVoice } from '../../types';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { shownRoles } from '../../utils/voices';
import Button from '../ui/Button';

const FIRST_ROLES = 6;

interface CharacterVoicesProps {
  voices: ICharacterVoice[];
  showSpoilers: boolean;
  blurAdult: boolean;
}

/** The voice actors of a character, and their other characters in the titles that the owner logged. */
export default function CharacterVoices({ voices, showSpoilers, blurAdult }: CharacterVoicesProps) {
  return (
    <section className="flex flex-col gap-3" aria-label="Voice">
      <h4 className="font-semibold">Voice</h4>
      {voices.map((voice) => (
        <Voice key={voice.id} voice={voice} showSpoilers={showSpoilers} blurAdult={blurAdult} />
      ))}
    </section>
  );
}

function Voice({ voice, showSpoilers, blurAdult }: { voice: ICharacterVoice; showSpoilers: boolean; blurAdult: boolean }) {
  const [showsAll, setShowsAll] = useState(false);
  const roles = shownRoles(voice, showSpoilers);
  const shown = showsAll ? roles : roles.slice(0, FIRST_ROLES);
  return (
    <div className="flex flex-col gap-3">
      <p>
        {voice.original ?? voice.name}
        {voice.original && <span className="text-sm text-base-content/70"> {voice.name}</span>}
      </p>
      {roles.length > 0 ? (
        <>
          <p className="text-sm text-base-content/70">You also heard this voice as:</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {shown.map((role) => (
              <Role key={role.characterId} role={role} blurAdult={blurAdult} />
            ))}
          </ul>
          {roles.length > shown.length && (
            <Button size="sm" appearance="outline" className="self-start" onClick={() => setShowsAll(true)}>
              Show {roles.length - shown.length} more
            </Button>
          )}
        </>
      ) : (
        <p className="text-sm text-base-content/70">You did not hear this voice in another title with a log.</p>
      )}
    </div>
  );
}

function Role({ role, blurAdult }: { role: IHeardCharacter; blurAdult: boolean }) {
  return (
    <li className="flex min-w-0 items-center gap-3">
      <div className="h-16 w-12 shrink-0 overflow-hidden rounded-field bg-base-300">
        {role.image && (
          <img
            src={role.image}
            alt=""
            loading="lazy"
            className={blurAdult && role.isAdultImage ? 'size-full object-cover object-top blur-md' : 'size-full object-cover object-top'}
          />
        )}
      </div>
      <div className="min-w-0 text-sm">
        <p className="font-medium break-words">{role.original ?? role.name}</p>
        {role.titles.map((title) => (
          <Link key={`${title.type}:${title.mediaId}`} to={`/${title.type}/${title.mediaId}`} className="block truncate text-base-content/70 hover:underline" lang={titleLang(title)}>
            {getMediaDisplayTitle(title, title.mediaId)}
          </Link>
        ))}
      </div>
    </li>
  );
}
