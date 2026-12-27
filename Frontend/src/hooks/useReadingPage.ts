import { useEffect, useState } from 'react';
import type { SearchResultType } from '../types';
import { isLink, siteOf } from '../utils/readingLink';

interface Page {
  link?: string;
  author: string;
}

/**
 * The link and the author of a new log of free reading. When the page of a typed link answers, `onFound` gets
 * its title, so the form can show the name and the cover.
 */
export function useReadingPage(
  type: string | null,
  name: string,
  results: SearchResultType[] | undefined,
  onFound: (title: SearchResultType) => void
) {
  const [page, setPage] = useState<Page | null>(null);
  const [typedAuthor, setAuthor] = useState<string>();
  const isReading = type === 'reading';
  const found = isReading && isLink(name) ? results?.find((title) => title.askedLink === name.trim()) : undefined;
  useEffect(() => {
    if (found) onFound(found);
    // The form makes a new function on each render, and only a new answer counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found]);

  return {
    isReading,
    author: typedAuthor ?? page?.author ?? siteOf(name),
    setAuthor,
    /** Keeps the link and the author of the title that the form shows now. */
    take: (title: SearchResultType) => setPage({ link: title.link, author: title.authors?.join(', ') ?? '' }),
    /** A changed name still belongs to its link, but not to a title that the owner selected. */
    rename: (next: string) => {
      if (!next.trim() || isLink(next) || !page?.link) setPage(null);
      if (!next.trim()) setAuthor(undefined);
    },
    reset: () => {
      setPage(null);
      setAuthor(undefined);
    },
    /** What the request of the log needs. The server reads a link that is still in the name. */
    fields: isReading ? { mediaLink: isLink(name) ? undefined : page?.link, mediaAuthor: typedAuthor } : {},
  };
}
