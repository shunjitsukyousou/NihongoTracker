import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { toast } from 'react-toastify';
import Button from '../../components/ui/Button';
import { getApiErrorMessage } from '../../utils/apiError';
import { shrinkPhoto } from '../../utils/photos';

/** Opens the photos of the device. A phone also offers its camera. */
export default function AddPhotoButton({ label, loading = false, onAdd }: {
  /** The name for a screen reader, because a page can have more than one of these buttons. */
  label: string;
  loading?: boolean;
  onAdd: (files: Blob[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [isReading, setIsReading] = useState(false);

  const read = async (files: File[]) => {
    setIsReading(true);
    const ready: Blob[] = [];
    try {
      for (const file of files) ready.push(await shrinkPhoto(file));
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
    setIsReading(false);
    if (ready.length) onAdd(ready);
  };

  return (
    <>
      <Button size="sm" appearance="ghost" aria-label={label} loading={loading || isReading} onClick={() => input.current?.click()}>
        {!loading && !isReading && <ImagePlus className="h-4 w-4" />}
        Add photo
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        aria-label={`${label}: file`}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // The same file again must also count as a change.
          event.target.value = '';
          if (files.length) void read(files);
        }}
      />
    </>
  );
}
