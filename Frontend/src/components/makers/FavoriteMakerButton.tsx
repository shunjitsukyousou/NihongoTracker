import { Heart } from 'lucide-react';
import { useFavoriteMakers } from '../../hooks/useFavoriteMakers';
import Button from '../ui/Button';

/** Adds a person or a studio to the favorites of the profile, or takes it off. */
export default function FavoriteMakerButton({ makerId }: { makerId: string }) {
  const { query, add, remove } = useFavoriteMakers();
  if (!query.data) return null;
  const isFavorite = query.data.some((maker) => maker.makerId === makerId);
  return (
    <Button
      size="sm"
      variant={isFavorite ? 'default' : 'primary'}
      appearance={isFavorite ? 'outline' : 'solid'}
      aria-pressed={isFavorite}
      loading={add.isPending || remove.isPending}
      onClick={() => (isFavorite ? remove : add).mutate(makerId)}
    >
      <Heart className={isFavorite ? 'size-4 fill-secondary text-secondary' : 'size-4'} aria-hidden="true" />
      {isFavorite ? 'In favorites' : 'Add to favorites'}
    </Button>
  );
}
