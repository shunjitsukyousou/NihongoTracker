import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toPng } from 'html-to-image';
import { toast } from 'react-toastify';
import { Download, Share2 } from 'lucide-react';
import { getStemWrappedFn } from '../api/stemApi';
import { getStudyWrappedFn } from '../api/studyApi';
import { getCardImageFn, getWrappedFn } from '../api/trackerApi';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import Button from '../components/ui/Button';
import DropdownSelect from '../components/ui/DropdownSelect';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import BothWrappedCard from '../components/wrapped/BothWrappedCard';
import LanguageWrappedCard from '../components/wrapped/LanguageWrappedCard';
import StemWrappedCard from '../stem/components/StemWrappedCard';
import { stemKeys } from '../stem/queryKeys';
import { useStatsLanguage } from '../store/statsLanguage';
import { useStudyScope } from '../store/studyScope';
import { useUserDataStore } from '../store/userData';
import type { OutletProfileContextType } from '../types';
import { KEEP_SCROLL } from '../utils/keepScroll';
import { downloadFile } from '../utils/downloadFile';
import { shareStatsImage } from '../utils/shareStatsImage';

/** Width of the exported image. The card uses container queries, so it lays out the same at any viewport. */
const EXPORT_WIDTH = 1200;
const TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const TEXTS = {
  languages: { file: 'nihongo', title: 'Nihongo Wrapped', study: 'language immersion' },
  stem: { file: 'stem', title: 'STEM Wrapped', study: 'STEM study' },
  both: { file: 'study', title: 'Wrapped', study: 'study' },
};

/**
 * Replace each image in the export copy with a same-origin object URL from the card image proxy.
 * The PNG export cannot read cross-origin images without CORS headers.
 */
async function inlineExportImages(node: HTMLElement) {
  const objectUrls: string[] = [];
  await Promise.all(
    [...node.querySelectorAll('img')].map(async (img) => {
      const source = img.getAttribute('src');
      if (!source || source.startsWith('data:') || source.startsWith('blob:'))
        return;
      // A lazy image outside the window does not load.
      img.loading = 'eager';
      try {
        const url = URL.createObjectURL(await getCardImageFn(source));
        objectUrls.push(url);
        img.src = url;
      } catch {
        img.src = TRANSPARENT_PIXEL;
      }
      await img.decode().catch(() => undefined);
    })
  );
  return () => objectUrls.forEach((url) => URL.revokeObjectURL(url));
}

export default function WrappedScreen() {
  const { user, username } = useOutletContext<OutletProfileContextType>();
  const loggedUser = useUserDataStore((state) => state.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const yearParam = Number(searchParams.get('year')) || undefined;
  const [exporting, setExporting] = useState<'download' | 'share' | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);

  const scope = useStudyScope();
  const chosenLanguage = useStatsLanguage();
  // The numbers of both sides together count all languages.
  const statsLanguage = scope === 'both' ? undefined : chosenLanguage;
  const options = { staleTime: 5 * 60_000, retry: false, meta: { silentError: true } };
  const languages = useQuery({
    ...options,
    queryKey: ['wrapped', username, yearParam ?? 'current', statsLanguage],
    queryFn: () => getWrappedFn(username, yearParam, statsLanguage),
    enabled: Boolean(username) && scope !== 'stem',
  });
  const stem = useQuery({
    ...options,
    queryKey: stemKeys.wrapped(yearParam),
    queryFn: () => getStemWrappedFn(yearParam),
    enabled: scope !== 'languages',
  });
  const both = useQuery({
    ...options,
    queryKey: ['study', 'wrapped', yearParam ?? 'current'],
    queryFn: () => getStudyWrappedFn(yearParam),
    enabled: scope === 'both',
  });
  const queries = { languages: [languages], stem: [stem], both: [both, languages, stem] }[scope];

  const year = queries[0].data?.year;
  const years = queries[0].data?.availableYears ?? [];
  const texts = TEXTS[scope];
  const fileName = `${texts.file}-wrapped-${username}-${year ?? ''}.png`;
  const shareTitle = `${username}'s ${texts.title} ${year ?? ''}`;
  const shareText = `My ${year ?? ''} in ${texts.study} on NihongoTracker.`;

  useEffect(() => {
    if (!exporting) return;
    let cancelled = false;
    const mode = exporting;
    // Wait for the hidden copy to lay out and for its images to load.
    const timer = window.setTimeout(async () => {
      const node = exportRef.current;
      if (!node || cancelled) return;
      try {
        const release = await inlineExportImages(node);
        const dataUrl = await toPng(node, {
          pixelRatio: 2,
          imagePlaceholder: TRANSPARENT_PIXEL,
        }).finally(release);
        const blob = await (await fetch(dataUrl)).blob();
        if (mode === 'download') {
          downloadFile(blob, fileName);
        } else {
          const result = await shareStatsImage(
            blob,
            fileName,
            shareTitle,
            shareText
          );
          if (result === 'downloaded')
            toast.info('Sharing is not available here, so the image was downloaded.');
        }
      } catch (error) {
        if (!(error instanceof Error && error.name === 'AbortError')) {
          toast.error('Could not create the image. Try again.');
        }
      } finally {
        if (!cancelled) setExporting(null);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [exporting, fileName, shareTitle, shareText]);

  const failed = queries.find((query) => query.isError);
  const owner = { username, avatar: user?.avatar, banner: user?.banner };
  const blurAdult = loggedUser?.settings?.blurAdultContent ?? false;
  const card =
    scope === 'both'
      ? both.data &&
        languages.data &&
        stem.data && (
          <BothWrappedCard stats={both.data} languages={languages.data} stem={stem.data} owner={owner} blurAdult={blurAdult} />
        )
      : scope === 'stem'
        ? stem.data && <StemWrappedCard stats={stem.data} owner={owner} />
        : languages.data && <LanguageWrappedCard stats={languages.data} owner={owner} blurAdult={blurAdult} />;

  return (
    <div className="flex justify-center px-4 py-4 sm:px-6 sm:py-8">
      <div className="flex w-full max-w-7xl flex-col gap-4">
        <StudyScopeSwitch />
        {failed ? (
          <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />
        ) : !card ? (
          <PageLoader />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <DropdownSelect
                className="select select-sm w-32"
                value={String(year)}
                onChange={(event) => setSearchParams({ year: event.target.value }, KEEP_SCROLL)}
                aria-label="Year"
              >
                {years.map((other) => (
                  <option key={other} value={other}>
                    {other}
                  </option>
                ))}
              </DropdownSelect>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  appearance="outline"
                  onClick={() => setExporting('download')}
                  disabled={exporting !== null}
                  loading={exporting === 'download'}
                >
                  <Download className="h-4 w-4" />
                  Download
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setExporting('share')}
                  disabled={exporting !== null}
                  loading={exporting === 'share'}
                >
                  <Share2 className="h-4 w-4" />
                  Share
                </Button>
              </div>
            </div>
            {card}
          </>
        )}
      </div>
      {exporting &&
        createPortal(
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-[-10000px] top-0"
            style={{ width: EXPORT_WIDTH }}
          >
            <div ref={exportRef} className="bg-base-200 p-6">
              {card}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
