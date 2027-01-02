import Spinner from './ui/Spinner';
import FailedSources from './FailedSources';
import OwnTitleModal from './OwnTitleModal';
import { useOpenLog } from '../hooks/useLogStart';
import { hasAdultCover } from '../utils/adultCover';
import { titleStart } from '../utils/logStart';
import { getApiErrorMessage } from '../utils/apiError';
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Plus,
  ChevronDown,
  X,
} from 'lucide-react';
import { multiSearchMediaFn, searchMediaFn } from '../api/trackerApi';
import { IMediaDocument, SearchResultType } from '../types';
import { useDebounce } from '../hooks/useDebounce';
import { useSearchType } from '../hooks/useSearchType';
import { useUserDataStore } from '../store/userData';
import SearchResultParts from './SearchResultParts';
import StatusMark from './StatusMark';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { SEARCH_KEYS } from '../utils/keys';
import { KeyCaps } from './ui/KeyCaps';
import { MEDIA_TYPE_OPTIONS } from '../utils/logTypes';
import { limitResults } from '../utils/searchResults';
import { getMediaDisplayTitle } from '../utils/mediaTitle';
import { useEscape } from '../hooks/useEscape';
import { useListedStatus } from '../hooks/useListedStatus';
import { useTitleContextMenu } from '../store/titleContextMenu';

const MEDIA_TYPE_FILTERS = [
  { value: 'all', label: 'All types', icon: Search, color: '' },
  ...MEDIA_TYPE_OPTIONS.map(({ value, label }) => {
    const { icon, color } = mediaTypeConfig(value);
    return { value: value as string, label, icon, color };
  }),
];

const MAX_RESULTS = 15;
const RESULTS_OF_ONE_TYPE = 10;
const NO_RESULTS: SearchResultType[] = [];

function MediaResultRow({
  media,
  showsType,
  isSelected,
  isHovered,
  onSelect,
  onLog,
  blurAdult,
  inputRef,
  onMouseEnter,
  onMouseLeave,
}: {
  media: SearchResultType;
  showsType: boolean;
  isSelected: boolean;
  isHovered: boolean;
  onSelect: () => void;
  onLog: () => void;
  blurAdult: boolean;
  /** Gets the focus back from the menu of the title. */
  inputRef: React.RefObject<HTMLInputElement | null>;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const shouldBlur =
    hasAdultCover(media) &&
    blurAdult;
  const menu = useTitleContextMenu(media, inputRef);
  const isActive = isHovered || isSelected || menu.isOpen;
  // The menu can change the status after the search, so the list has the newest one.
  const listed = useListedStatus(media);
  const marked = listed === undefined ? media : { ...media, mediaStatus: listed === 'unset' ? null : listed, isCompleted: false };

  return (
    <div
      data-selected={isHovered || isSelected}
      className={`relative w-full flex items-center gap-3 px-4 overflow-hidden transition-all duration-200 ${
        isActive
          ? 'bg-primary/15 border-l-3 border-primary pl-3.5'
          : 'hover:bg-base-content/5'
      }`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onContextMenu={menu.onContextMenu}
    >
      {/* Background banner image (coverImage preferred, contentImage fallback) */}
      {(media.coverImage || media.contentImage) && (
        <div className="absolute inset-0 pointer-events-none">
          <img
            src={media.coverImage || media.contentImage}
            alt=""
            className={`absolute inset-0 w-full h-full object-cover ${shouldBlur ? 'blur-lg' : ''}`}
          />
          <div
            className={`absolute inset-0 bg-gradient-to-r ${
              isActive
                ? 'from-primary/30 via-base-100/70 to-base-100/50'
                : 'from-base-100/95 via-base-100/80 to-base-100/60'
            }`}
          />
        </div>
      )}

      <button
        type="button"
        className="relative z-10 flex items-center gap-3 flex-1 min-w-0 py-3 cursor-pointer"
        onClick={onSelect}
      >
        <SearchResultParts media={media} isBlurred={shouldBlur} isActive={isActive} showsType={showsType} />
        {/* The same width in each row keeps the types in one column. */}
        <span className={`flex flex-shrink-0 justify-end ${showsType ? 'sm:w-26' : ''}`}>
          <StatusMark media={marked} />
        </span>
      </button>
      <button
        type="button"
        data-own-action
        className="btn btn-sm relative z-10 flex-shrink-0"
        aria-label={`Log ${getMediaDisplayTitle(media)}`}
        onClick={onLog}
      >
        <Plus className="w-4 h-4" />
        Log
      </button>
    </div>
  );
}

function SearchModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [mediaTypeFilter, setMediaTypeFilter] = useSearchType();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [keyboardSelectionVisible, setKeyboardSelectionVisible] =
    useState(false);
  const openLog = useOpenLog();
  /** The name for a new title by hand. */
  const [adding, setAdding] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { user } = useUserDataStore();
  const blurAdult = user?.settings?.blurAdultContent ?? false;
  const hideAdultFromSearch = user?.settings?.hideAdultFromSearch ?? false;

  const debouncedQuery = useDebounce(query, 300);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setHoveredIndex(null);
      setKeyboardSelectionVisible(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const hasQuery = debouncedQuery.trim().length >= 2;
  const search = useQuery({
    queryKey: ['quickSearch', mediaTypeFilter, debouncedQuery],
    queryFn: () =>
      mediaTypeFilter === 'all'
        ? multiSearchMediaFn({ search: debouncedQuery, perPage: 3 })
        : searchMediaFn({ type: mediaTypeFilter, search: debouncedQuery, perPage: RESULTS_OF_ONE_TYPE }),
    enabled: isOpen && hasQuery,
    placeholderData: keepPreviousData,
    // The server also finds saved titles without the internet.
    networkMode: 'always',
    retry: false,
    refetchOnWindowFocus: false,
    meta: { silentError: true },
  });
  const isSearching = search.isLoading || (search.isFetching && search.isPlaceholderData);
  const searchError = search.error ? getApiErrorMessage(search.error) : '';
  const mediaResults = useMemo(() => {
    const found = hasQuery && search.data ? search.data : NO_RESULTS;
    return hideAdultFromSearch ? found.filter((item) => !item.isAdult) : found;
  }, [hasQuery, search.data, hideAdultFromSearch]);

  // After a change of the type, the results of the last search stay until the new ones arrive.
  const allResults = useMemo<SearchResultType[]>(
    () =>
      mediaTypeFilter === 'all'
        ? limitResults(mediaResults, MAX_RESULTS)
        : mediaResults.filter((media) => media.type === mediaTypeFilter),
    [mediaResults, mediaTypeFilter]
  );

  const allResultsRef = useRef(allResults);
  allResultsRef.current = allResults;

  // Mirror hoveredIndex/selectedIndex into refs so the keydown listener reads
  // the latest values without re-subscribing on every hover.
  const hoveredIndexRef = useRef(hoveredIndex);
  hoveredIndexRef.current = hoveredIndex;
  const selectedIndexRef = useRef(selectedIndex);
  selectedIndexRef.current = selectedIndex;

  const handleSelect = useCallback(
    (media: SearchResultType) => {
      navigate(`/${media.type}/${media.contentId}`);
      onClose();
    },
    [navigate, onClose]
  );

  const handleLog = useCallback(
    (media: SearchResultType) => {
      openLog({ ...titleStart(media as IMediaDocument), focusAmount: true });
      onClose();
    },
    [openLog, onClose]
  );

  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [typeMenuPosition, setTypeMenuPosition] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);
  const typeTriggerRef = useRef<HTMLButtonElement>(null);
  const typeMenuRef = useRef<HTMLUListElement>(null);
  const typeMenuOpenRef = useRef(typeMenuOpen);
  typeMenuOpenRef.current = typeMenuOpen;

  useEffect(() => {
    if (!isOpen) setTypeMenuOpen(false);
  }, [isOpen]);

  // The modal box clips overflow, so the menu uses fixed viewport coordinates.
  useLayoutEffect(() => {
    if (!typeMenuOpen) {
      setTypeMenuPosition(null);
      return undefined;
    }

    const updatePosition = () => {
      const trigger = typeTriggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportPadding = 8;
      setTypeMenuPosition({
        top: rect.bottom + 4,
        left: Math.max(viewportPadding, rect.left),
        maxHeight: Math.max(
          120,
          window.innerHeight - rect.bottom - 4 - viewportPadding
        ),
      });
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !typeTriggerRef.current?.contains(target) &&
        !typeMenuRef.current?.contains(target)
      ) {
        setTypeMenuOpen(false);
      }
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [typeMenuOpen]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      // The input method uses these keys while it converts Japanese or Chinese text.
      if (e.isComposing) return;
      // A menu, or a dialog that it opened, has its own keys.
      const layer = (e.target as Element).closest?.('[role="menu"], dialog');
      if (layer && layer !== dialogRef.current) return;
      const results = allResultsRef.current;
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setKeyboardSelectionVisible(true);
          setSelectedIndex((prev) =>
            prev < results.length - 1 ? prev + 1 : 0
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setKeyboardSelectionVisible(true);
          setSelectedIndex((prev) =>
            prev > 0 ? prev - 1 : results.length - 1
          );
          break;
        case 'Enter': {
          // The focused button has its own action.
          if ((e.target as Element).closest?.('[data-own-action]')) return;
          e.preventDefault();
          const index = hoveredIndexRef.current ?? selectedIndexRef.current;
          if (results[index]) {
            (e.shiftKey ? handleLog : handleSelect)(results[index]);
          }
          break;
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleSelect, handleLog]);

  useEscape(() => {
    if (typeMenuOpenRef.current) setTypeMenuOpen(false);
    else onClose();
  }, isOpen);

  // Reset selection when results change
  useEffect(() => {
    setSelectedIndex(0);
    setHoveredIndex(null);
    setKeyboardSelectionVisible(false);
  }, [allResults]);

  // Scroll selected item into view
  useEffect(() => {
    if (
      !resultsRef.current ||
      !keyboardSelectionVisible ||
      hoveredIndex != null
    ) {
      return;
    }
    const selected = resultsRef.current.querySelector('[data-selected="true"]');
    selected?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, hoveredIndex, keyboardSelectionVisible]);

  const ownTitleForm = adding !== null && (
    <OwnTitleModal
      initialName={adding}
      initialType={mediaTypeFilter}
      onClose={() => setAdding(null)}
      onSaved={(media) => navigate(`/${media.type}/${media.contentId}`)}
    />
  );

  if (!isOpen) return ownTitleForm || null;

  const hasResults = allResults.length > 0;
  const isAllTypes = mediaTypeFilter === 'all';
  const chosenType = MEDIA_TYPE_FILTERS.find(({ value }) => value === mediaTypeFilter) ?? MEDIA_TYPE_FILTERS[0];
  const TypeIcon = chosenType.icon;

  return (
    <>
    {ownTitleForm}
    <dialog
      ref={dialogRef}
      className="modal modal-bottom sm:modal-middle modal-open"
      onClick={onClose}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      <div
        className="modal-box max-w-2xl p-0 overflow-hidden border border-base-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-base-content/10">
          <div className="flex-shrink-0">
            <button
              ref={typeTriggerRef}
              type="button"
              className="btn btn-sm gap-2 px-2.5 font-medium"
              title="Filter by media type"
              aria-label={`Filter by media type: ${chosenType.label}`}
              aria-haspopup="menu"
              aria-expanded={typeMenuOpen}
              onClick={() => setTypeMenuOpen((open) => !open)}
            >
              <TypeIcon className={`w-4 h-4 ${chosenType.color}`} />
              <span className="sr-only sm:not-sr-only">{chosenType.label}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>
            {typeMenuOpen && typeMenuPosition && createPortal(
              <ul
                ref={typeMenuRef}
                role="menu"
                className="menu menu-sm flex-nowrap z-[1000] w-44 overflow-y-auto surface-raised p-1"
                style={{
                  position: 'fixed',
                  top: typeMenuPosition.top,
                  left: typeMenuPosition.left,
                  maxHeight: typeMenuPosition.maxHeight,
                }}
              >
                {MEDIA_TYPE_FILTERS.map((opt) => (
                  <li key={opt.value}>
                    <button
                      type="button"
                      role="menuitem"
                      className={mediaTypeFilter === opt.value ? 'active' : ''}
                      onClick={() => {
                        setMediaTypeFilter(opt.value);
                        setTypeMenuOpen(false);
                        inputRef.current?.focus();
                      }}
                    >
                      <opt.icon className={`w-4 h-4 ${opt.color}`} />
                      {opt.label}
                    </button>
                  </li>
                ))}
              </ul>,
              typeTriggerRef.current?.closest('dialog') ?? document.body,
            )}
          </div>
          <input
            ref={inputRef}
            type="text"
            className="min-w-0 flex-1 bg-transparent outline-none text-base placeholder:text-base-content/30"
            placeholder="Search media..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // A held key that deletes the text must not also change the type.
              if (e.key === 'Backspace' && !e.repeat && query === '') setMediaTypeFilter('all');
            }}
          />
          {isSearching && (
            <Spinner size="sm" className="text-primary" />
          )}
          <button className="btn btn-ghost btn-sm btn-circle" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>


        <div
          ref={resultsRef}
          className="max-h-[28rem] overflow-y-auto overscroll-contain"
        >
          {!hasQuery && (
            <div className="px-4 py-16 text-center text-base-content/70">
              <Search className="w-8 h-8 mx-auto mb-3 opacity-30" />
              <p className="text-sm">Type at least 2 characters to search</p>
              <p className="text-xs mt-1 text-base-content/25">
                Search across anime, manga, novels, games, and more
              </p>
            </div>
          )}

          {hasQuery && !isSearching && <FailedSources search={debouncedQuery} />}

          {hasQuery && !isSearching && !hasResults && (
            <div className="px-4 py-16 text-center text-base-content/70">
              {searchError ? (
                <p className="text-sm text-error" role="alert">{searchError}</p>
              ) : (
                <p className="text-sm">
                  {`No results found for “${debouncedQuery}”`}
                </p>
              )}
            </div>
          )}

          {hasResults && (
            <div className="divide-y divide-base-content/5">
              {allResults.map((media, index) => {
                const isKeyboardSelected =
                  keyboardSelectionVisible && index === selectedIndex;
                return (
                  <MediaResultRow
                    key={`${media.type}-${media.contentId}`}
                    media={media}
                    showsType={isAllTypes}
                    isSelected={isKeyboardSelected}
                    isHovered={index === hoveredIndex}
                    blurAdult={blurAdult}
                    inputRef={inputRef}
                    onSelect={() => handleSelect(media)}
                    onLog={() => handleLog(media)}
                    onMouseEnter={() => setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                );
              })}
            </div>
          )}

          {hasQuery && !isSearching && (
            <div className="border-t border-base-content/5">
              <button
                type="button"
                data-own-action
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm cursor-pointer hover:bg-base-content/5"
                onClick={() => {
                  setAdding(query);
                  onClose();
                }}
              >
                <span className="flex w-9 h-9 flex-shrink-0 items-center justify-center rounded-md border border-dashed border-base-content/30">
                  <Plus className="w-4 h-4" />
                </span>
                <span className="truncate text-base-content/70">
                  Add <span className="font-semibold text-base-content">{query.trim()}</span> by hand
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="hidden sm:flex items-center justify-between px-4 py-2 border-t border-base-content/10 text-xs text-base-content/70">
          <div className="flex items-center gap-3">
            {SEARCH_KEYS.map(({ key, name }) => (
              <span key={key} className="flex items-center gap-1">
                <KeyCaps of={key} />
                {name}
              </span>
            ))}
          </div>
          {!isAllTypes && query === '' && (
            <span className="flex items-center gap-1">
              <KeyCaps of="backspace" />
              All types
            </span>
          )}
        </div>
      </div>
      <form method="dialog" className="modal-backdrop">
        <button onClick={onClose}>close</button>
      </form>
    </dialog>
    </>
  );
}

export default SearchModal;
