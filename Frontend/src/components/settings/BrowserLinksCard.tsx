import { useQuery } from '@tanstack/react-query';
import { Copy, ExternalLink } from 'lucide-react';
import { toast } from 'react-toastify';
import { getExtensionFolderFn } from '../../api/browserLinksApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import Button from '../ui/Button';

/** How to add the extension that opens the pages of the sources in the app. */
export default function BrowserLinksCard() {
  const status = useProgramStatus();
  const { data: folder } = useQuery({
    queryKey: ['programs', 'browser-links'],
    queryFn: getExtensionFolderFn,
    enabled: Boolean(status),
    staleTime: Infinity,
  });
  if (!folder) return null;

  const copy = () =>
    navigator.clipboard.writeText(folder).then(
      () => toast.success('Folder copied'),
      () => toast.error('Could not copy. Select the text instead.')
    );

  return (
    <section className="card surface" aria-labelledby="browser-links">
      <div className="card-body gap-4">
        <h2 id="browser-links" className="card-title">
          <ExternalLink className="size-5 text-primary" />
          Links in your browser
        </h2>
        <p>
          With the extension, the pages of titles on VNDB, AniList, IGDB, Jiten, TVmaze, Google Books, and Open Library open
          here. YouTube stays in the browser.
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            In Chrome, Edge, or Brave, open <code>chrome://extensions</code> and turn on Developer mode.
          </li>
          <li>
            Press Load unpacked and choose this folder:
            <span className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 break-all">{folder}</code>
              <Button size="sm" onClick={() => void copy()}>
                <Copy className="size-4" />
                Copy
              </Button>
            </span>
          </li>
        </ol>
        <p className="text-sm text-base-content/70">
          The icon of the extension turns it off and on. While NihongoTracker is closed, the sites open as usual.
        </p>
      </div>
    </section>
  );
}
