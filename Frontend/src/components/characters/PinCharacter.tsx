import { Pin, PinOff } from 'lucide-react';
import Button from '../ui/Button';
import { useFavoriteCharacters } from '../../hooks/useFavoriteCharacters';

interface PinCharacterProps {
  title: { type: string; mediaId: string };
  characterId: string;
}

export default function PinCharacter({ title, characterId }: PinCharacterProps) {
  const { query, pin, unpin } = useFavoriteCharacters();
  if (!query.data) return null;
  const isPinned = query.data.some((character) => character.characterId === characterId);
  return (
    <Button
      size="sm"
      appearance="outline"
      className="self-start"
      loading={pin.isPending || unpin.isPending}
      onClick={() => (isPinned ? unpin.mutate(characterId) : pin.mutate({ title, characterId }))}
    >
      {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
      {isPinned ? 'Remove from profile' : 'Pin to profile'}
    </Button>
  );
}
