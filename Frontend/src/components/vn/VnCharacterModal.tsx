import { useState } from 'react';
import { Plus } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import CharacterAbout from '../characters/CharacterAbout';
import CharacterVoices from '../characters/CharacterVoices';
import VnRouteControls from './VnRouteControls';
import { VnEndingsSection } from './VnEndings';
import { vnRouteLabel } from '../../utils/vnRoutes';
import { VN_ROUTE_TYPES, type VnRouteActions } from '../../hooks/useVnRoutes';
import type {
  IVnCharacter,
  IVnEnding,
  IVnEndingGroup,
  IVnRoute,
  ICharacterVoice,
  VnRouteType,
} from '../../types';
import { ROUTE_TYPE_LABELS } from '../../constants/labels';

interface VnCharacterModalProps {
  character: IVnCharacter | null;
  title: { type: string; mediaId: string; language?: string | null };
  routes: IVnRoute[];
  endings?: IVnEndingGroup;
  /** Undefined until VNDB answers, and for a character without a voice. */
  voices?: ICharacterVoice[];
  /** Open the ending list at once, when the user chose the ending badges */
  endingsOpen?: boolean;
  /** Open the ending form for this character. Set for signed-in users. */
  onAddEnding?: (characterId: string) => void;
  onDeleteEnding?: (ending: IVnEnding) => void;
  actions: VnRouteActions;
  loggedIn: boolean;
  showSpoilers: boolean;
  blurAdult: boolean;
  onClose: () => void;
}

export default function VnCharacterModal({
  character,
  title,
  routes,
  endings,
  voices,
  endingsOpen = false,
  onAddEnding,
  onDeleteEnding,
  actions,
  loggedIn,
  showSpoilers,
  blurAdult,
  onClose,
}: VnCharacterModalProps) {
  const [newType, setNewType] = useState<VnRouteType>('main');

  return (
    <Modal open={character !== null} onClose={onClose} size="lg" title={character?.name}>
      {character && (
        <div className="flex flex-col gap-4">
          <CharacterAbout character={character} title={title} showSpoilers={showSpoilers} blurAdult={blurAdult} />

          {voices && voices.length > 0 && (
            <>
              <div className="divider my-0" />
              <CharacterVoices voices={voices} showSpoilers={showSpoilers} blurAdult={blurAdult} />
            </>
          )}

          <div className="divider my-0" />
          <div className="flex flex-col gap-3">
            <h4 className="font-semibold">Routes</h4>
            {routes.map((route) => (
              <div key={route._id} className="flex flex-col gap-1">
                {routes.length > 1 && <p className="text-sm font-medium">{vnRouteLabel(route)}</p>}
                <VnRouteControls route={route} actions={actions} loggedIn={loggedIn} />
              </div>
            ))}
            {routes.length === 0 && (
              <p className="text-sm text-base-content/70">No route is registered for this character.</p>
            )}
            {routes.length === 0 && loggedIn && (
              <div className="flex flex-wrap items-center gap-2">
                <DropdownSelect
                  className="select select-sm w-40"
                  aria-label="Route type"
                  value={newType}
                  onChange={(event) => setNewType(event.target.value as VnRouteType)}
                >
                  {VN_ROUTE_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {ROUTE_TYPE_LABELS[value]}
                    </option>
                  ))}
                </DropdownSelect>
                <Button
                  size="sm"
                  variant="primary"
                  loading={actions.create.isPending}
                  onClick={() =>
                    actions.create.mutate({
                      name: character.name,
                      characterId: character.characterId,
                      type: newType,
                      spoiler: character.spoiler,
                    })
                  }
                >
                  <Plus className="w-4 h-4" />
                  This character has a route
                </Button>
              </div>
            )}
          </div>

          {(endings || onAddEnding) && (
            <>
              <div className="divider my-0" />
              {endings ? (
                <VnEndingsSection
                  group={endings}
                  title="Endings"
                  showSpoilers={showSpoilers}
                  defaultOpen={endingsOpen}
                  onDelete={onDeleteEnding}
                />
              ) : (
                <h4 className="font-semibold">Endings</h4>
              )}
              {onAddEnding && (
                <Button
                  size="sm"
                  appearance="outline"
                  className="self-start"
                  onClick={() => onAddEnding(character.characterId)}
                >
                  <Plus className="w-4 h-4" />
                  Add ending
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
