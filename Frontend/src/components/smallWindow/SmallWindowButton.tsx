import { PictureInPicture2 } from 'lucide-react';
import { usePhoneAccess } from '../../hooks/usePhoneAccess';
import { openSmallWindow } from '../../utils/smallWindow';
import Button from '../ui/Button';

/** Opens the small window of the timer. A phone has no place for it. */
export default function SmallWindowButton() {
  const { data: onComputer } = usePhoneAccess();
  if (!onComputer) return null;
  return (
    <Button size="sm" shape="square" aria-label="Small window" title="Small window" onClick={openSmallWindow}>
      <PictureInPicture2 className="h-4 w-4" />
    </Button>
  );
}
