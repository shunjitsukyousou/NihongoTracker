import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { searchMediaFn } from '../../api/trackerApi';
import BookSourceSelect from '../../components/BookSourceSelect';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import RowButton from '../../components/ui/RowButton';
import { useBookSource, type BookSource } from '../../hooks/useBookSource';
import type { SearchResultType } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { bookDetails } from '../../utils/bookDetails';
import { LANGUAGE_CHOICES, languageName } from '../../utils/immersionLanguages';
import ResourceCover from './ResourceCover';

const LANGUAGE_KEY = 'nihongo:stem:book-language';

function savedLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_KEY) || 'en';
  } catch {
    return 'en';
  }
}

/** Finds a book, so the form can fill its title, authors, cover, and pages. */
export default function BookSearch({ onSelect }: { onSelect: (book: SearchResultType) => void }) {
  const [text, setText] = useState('');
  const [language, setLanguage] = useState(savedLanguage);
  const [wanted, setWanted] = useState<{ text: string; language: string; source: BookSource } | null>(null);
  const [source, setSource] = useBookSource();
  const { data, error, isFetching } = useQuery({
    queryKey: ['stem', 'book-search', wanted],
    queryFn: () => searchMediaFn({ type: 'book', search: wanted!.text, language: wanted!.language, source: wanted!.source, perPage: 20 }),
    enabled: Boolean(wanted),
    retry: false,
  });

  const start = (code = language, from = source) => {
    if (text.trim()) setWanted({ text: text.trim(), language: code, source: from });
  };

  return (
    <Field label="Find a book" aside="Optional" error={error ? getApiErrorMessage(error) : undefined}>
      {(id) => (
        <>
          <div className="flex flex-wrap gap-2">
            <input
              id={id}
              type="search"
              className="input grow basis-full sm:basis-0 focus:input-primary"
              placeholder="Title or author"
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                // Enter must not save the form.
                if (event.key !== 'Enter') return;
                event.preventDefault();
                start();
              }}
            />
            <DropdownSelect
              aria-label="Language of the book"
              value={language}
              onChange={(event) => {
                const code = event.target.value;
                setLanguage(code);
                try {
                  localStorage.setItem(LANGUAGE_KEY, code);
                } catch {
                  /* The next search starts with English again. */
                }
                if (wanted) start(code);
              }}
            >
              {LANGUAGE_CHOICES.map((code) => (
                <option key={code} value={code}>
                  {languageName(code)}
                </option>
              ))}
            </DropdownSelect>
            <BookSourceSelect
              value={source}
              onChange={(next) => {
                setSource(next);
                if (wanted) start(language, next);
              }}
            />
            <Button loading={isFetching} onClick={() => start()}>
              <Search className="h-4 w-4" aria-hidden="true" />
              Search
            </Button>
          </div>
          {wanted && data && (
            <ul className="mt-2 max-h-64 overflow-y-auto rounded-box border border-base-300 p-1">
              {data.map((book) => (
                <li key={book.contentId}>
                  <RowButton
                    onClick={() => {
                      onSelect(book);
                      setWanted(null);
                    }}
                  >
                    <ResourceCover kind="textbook" image={book.coverImage ?? book.contentImage ?? null} className="h-14 w-10" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium">{book.title.contentTitleNative}</span>
                      <span className="block truncate text-xs text-base-content/70">
                        {bookDetails(book)}
                      </span>
                    </span>
                  </RowButton>
                </li>
              ))}
              {!data.length && <li className="px-3 py-4 text-center text-sm text-base-content/70">No books found.</li>}
            </ul>
          )}
        </>
      )}
    </Field>
  );
}
