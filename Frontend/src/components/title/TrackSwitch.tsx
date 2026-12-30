import type { IMediaDocument } from '../../types';
import { languageName } from '../../utils/immersionLanguages';

/** Chooses the language whose status and progress the page of a title shows. */
export default function TrackSwitch({ media, onChoose }: { media: IMediaDocument; onChoose: (language: string) => void }) {
  if (!media.tracks) return null;
  return (
    <div className="join w-full" role="group" aria-label="Language of the progress">
      {media.tracks.map(({ language }) => {
        const isShown = language === media.trackLanguage;
        return (
          <button
            key={language}
            type="button"
            aria-pressed={isShown}
            className={isShown ? 'join-item btn btn-primary btn-sm flex-1' : 'join-item btn btn-outline btn-sm flex-1'}
            onClick={() => onChoose(language)}
          >
            {languageName(language)}
          </button>
        );
      })}
    </div>
  );
}
