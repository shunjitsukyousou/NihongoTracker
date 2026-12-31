import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { closeSmallWindowFn } from '../../api/smallWindowApi';
import { useSmallWindowSize } from '../../hooks/useSmallWindowSize';
import { isBareWindow } from '../../utils/smallWindow';
import Button from '../ui/Button';

/** A larger form of the small window, for a session with more buttons. It has a strip to move and close it. */
export default function SmallCard({ children }: { children: ReactNode }) {
  useSmallWindowSize('card');
  const isBare = isBareWindow();
  return (
    <>
      {isBare && (
        <div className="flex h-7 shrink-0 items-center justify-end px-1">
          <Button appearance="ghost" size="xs" shape="square" aria-label="Close" title="Close" onClick={() => void closeSmallWindowFn()}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
      <div className={`flex min-h-0 flex-1 flex-col px-3 pb-3 ${isBare ? '' : 'pt-3'}`}>{children}</div>
    </>
  );
}
