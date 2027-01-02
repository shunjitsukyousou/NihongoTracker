import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, EyeOff, Images } from 'lucide-react';
import Modal from './ui/Modal';
import Button from './ui/Button';
import { useArrowSteps } from '../hooks/useArrowSteps';
import { IMediaScreenshot } from '../types';

interface VnScreenshotGalleryProps {
  screenshots: IMediaScreenshot[];
  blurAdult: boolean;
}

/**
 * Show VNDB screenshots. The images load from the VNDB CDN, so the server
 * stores only their URLs.
 */
export default function VnScreenshotGallery({
  screenshots,
  blurAdult,
}: VnScreenshotGalleryProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const viewer = useRef<HTMLDivElement>(null);

  const step = (delta: number) =>
    setOpenIndex((index) =>
      index === null
        ? null
        : (index + delta + screenshots.length) % screenshots.length
    );
  const current = openIndex !== null ? screenshots[openIndex] : null;
  useArrowSteps(step, Boolean(current) && screenshots.length > 1, viewer);

  if (screenshots.length === 0) return null;

  return (
    <div className="card surface">
      <div className="card-body">
        <h2 className="card-title text-xl mb-2 flex items-center gap-2">
          <Images className="w-5 h-5" />
          Screenshots
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {screenshots.map((shot, index) => {
            const blurred = blurAdult && shot.isAdult;
            return (
              <button
                key={shot.url}
                type="button"
                className="relative aspect-4/3 overflow-hidden rounded-box bg-base-300"
                onClick={() => setOpenIndex(index)}
                aria-label={`Open screenshot ${index + 1}`}
              >
                <img
                  src={shot.thumbnailUrl}
                  alt=""
                  loading="lazy"
                  className={`size-full object-cover ${blurred ? 'blur-md scale-110' : ''}`}
                />
                {blurred && (
                  <span className="absolute inset-0 flex items-center justify-center text-base-content">
                    <EyeOff className="w-5 h-5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-base-content/70 mt-2">
          Screenshots from VNDB.
        </p>
      </div>

      <Modal
        open={current !== null}
        onClose={() => setOpenIndex(null)}
        size="xl"
        title={
          openIndex !== null
            ? `Screenshot ${openIndex + 1} of ${screenshots.length}`
            : undefined
        }
      >
        {current && (
          <div ref={viewer} className="flex flex-col gap-3">
            <img
              src={current.url}
              alt=""
              className="w-full h-auto rounded-box"
            />
            {screenshots.length > 1 && (
              <div className="flex justify-between">
                <Button
                  appearance="ghost"
                  size="sm"
                  aria-label="Previous screenshot"
                  onClick={() => step(-1)}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  appearance="ghost"
                  size="sm"
                  aria-label="Next screenshot"
                  onClick={() => step(1)}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
