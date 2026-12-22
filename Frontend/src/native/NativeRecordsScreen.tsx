import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CalendarRange, NotebookPen, Plus, Search, X } from "lucide-react";
import { getUserLogsFn } from "../api/trackerApi";
import { useUserDataStore } from "../store/userData";
import type { ILog } from "../types";
import CreateLogButton from "../components/CreateLogButton";
import LogCard from "../components/LogCard";
import { BulkLogToolbar, SelectableLogRow } from "../components/BulkLogEdit";
import Button from "../components/ui/Button";
import Field from "../components/ui/Field";
import Modal from "../components/ui/Modal";
import DatePickerInput from "../components/ui/DatePickerInput";
import InfiniteScrollSentinel from "../components/ui/InfiniteScrollSentinel";
import { SkeletonCard } from "../components/ui/Skeleton";
import { useTimezone } from "../hooks/useTimezone";
import { useNativePageState } from "./useNativePageState";
import { useStudyScope } from "../store/studyScope";
import SelectableStemLog from "../stem/components/SelectableStemLog";
import StemSelectionBar from "../stem/components/StemSelectionBar";
import StemLogList from "../stem/components/StemLogList";
import { useStemLogPages, useStemTopics } from "../stem/queries";
import { useStemSelection } from "../stem/useStemSelection";
import { dayRange } from "../stem/studyDays";
import { mixLogs } from "../utils/mixLogs";
import QueryError from "../components/ui/QueryError";
import { getLogTypeLabel } from "../utils/logTypes";

const types: ILog["type"][] = [
  "anime",
  "manga",
  "light-novel",
  "reading",
  "book",
  "vn",
  "game",
  "video",
  "movie",
  "tv show",
  "audio",
  "other",
];
interface Filters {
  search: string;
  type: string;
  start: string;
  end: string;
}
const emptyFilters: Filters = { search: "", type: "", start: "", end: "" };
const PERIODS = [
  { key: "today", days: 1, label: "Today" },
  { key: "week", days: 7, label: "7 days" },
  { key: "month", days: 30, label: "30 days" },
] as const;

/** Format a day as YYYY-MM-DD in the given time zone. */
function dayInZone(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(date);
}
function periodRange(days: number, timeZone: string) {
  const now = Date.now();
  return {
    start: dayInZone(new Date(now - (days - 1) * 86_400_000), timeZone),
    end: dayInZone(new Date(now), timeZone),
  };
}

export default function NativeRecordsScreen() {
  const user = useUserDataStore((store) => store.user);
  const [filters, setFilters] = useNativePageState<Filters>(
    "records:filters",
    emptyFilters,
  );
  const { timezone } = useTimezone();
  const scope = useStudyScope();
  // A type of media excludes all STEM logs.
  const withStem = scope === "both" && !filters.type;
  const stemFilter = {
    ...dayRange(filters.start, filters.end, timezone),
    ...(filters.search ? { search: filters.search } : {}),
  };
  const stem = useStemLogPages(stemFilter, withStem);
  const { tree } = useStemTopics(scope === "both");
  const [draft, setDraft] = useState(filters);
  const [open, setOpen] = useState(false);
  const [searchText, setSearchText] = useState(filters.search);
  useEffect(() => {
    if (searchText === filters.search) return undefined;
    const timer = setTimeout(
      () => setFilters((current) => ({ ...current, search: searchText.trim() })),
      350,
    );
    return () => clearTimeout(timer);
  }, [searchText, filters.search, setFilters]);
  const activePeriod = useMemo(
    () =>
      PERIODS.find((period) => {
        const range = periodRange(period.days, timezone);
        return range.start === filters.start && range.end === filters.end;
      })?.key,
    [filters.start, filters.end, timezone],
  );
  const customDates = Boolean(
    (filters.start || filters.end) && !activePeriod,
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const query = useInfiniteQuery({
    queryKey: ["logs", user?.username, "native-records", filters],
    queryFn: ({ pageParam }) =>
      getUserLogsFn(user!.username, {
        page: pageParam,
        limit: 20,
        sortBy: "date",
        sortDirection: "desc",
        search: filters.search || undefined,
        type: (filters.type || undefined) as ILog["type"] | undefined,
        start: filters.start || undefined,
        end: filters.end || undefined,
      }),
    initialPageParam: 1,
    getNextPageParam: (page, pages) =>
      page.filter((log) => !log.offlineStatus).length >= 20
        ? pages.length + 1
        : undefined,
    enabled: Boolean(user) && scope !== "stem",
  });
  const unique = new Map(
    (query.data?.pages.flat() ?? []).map((log) => [log._id, log]),
  );
  const logs = Array.from(unique.values()).sort(
    (a, b) => +new Date(b.date) - +new Date(a.date),
  );
  const mixed = mixLogs(
    { items: logs, dateOf: (log) => log.date, hasMore: Boolean(query.hasNextPage) },
    {
      items: withStem ? stem.logs : [],
      dateOf: (log) => log.date,
      hasMore: withStem && stem.query.hasNextPage,
    },
  );
  const stemSelection = useStemSelection(
    mixed.items.flatMap((entry) => (entry.side === "second" ? [entry.item] : [])),
    JSON.stringify([stemFilter, withStem]),
  );
  const isSelecting = selectedIds.size > 0 || stemSelection.chosen.length > 0;
  const isPending = query.isPending || (withStem && stem.query.isPending);
  const resetFilters = () => {
    setSearchText("");
    setFilters(emptyFilters);
  };
  const filtered = Boolean(
    filters.search || filters.type || filters.start || filters.end,
  );
  return (
    <section className="native-page space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <label className="input min-w-0 flex-1 focus-within:input-primary">
            <Search className="h-4 w-4 shrink-0 text-base-content/70" />
            <input
              type="search"
              className="grow"
              placeholder="Search logs"
              aria-label="Search logs"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
            {searchText && (
              <button
                type="button"
                className="btn btn-ghost btn-xs btn-circle"
                aria-label="Reset"
                onClick={() => {
                  setSearchText("");
                  setFilters((current) => ({ ...current, search: "" }));
                }}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          <Button
            appearance={customDates ? "solid" : "outline"}
            variant={customDates ? "primary" : "default"}
            shape="square"
            aria-label="Custom dates"
            aria-pressed={customDates}
            onClick={() => {
              setDraft(filters);
              setOpen(true);
            }}
          >
            <CalendarRange className="h-5 w-5" />
          </Button>
        </div>
        <div
          className="native-chip-row flex gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Filters"
        >
          {PERIODS.map((period) => (
            <Button
              key={period.key}
              size="sm"
              className="native-chip shrink-0 rounded-full"
              variant={activePeriod === period.key ? "primary" : "default"}
              appearance={activePeriod === period.key ? "solid" : "outline"}
              aria-pressed={activePeriod === period.key}
              onClick={() =>
                setFilters((current) => ({
                  ...current,
                  ...(activePeriod === period.key
                    ? { start: "", end: "" }
                    : periodRange(period.days, timezone)),
                }))
              }
            >
              {period.label}
            </Button>
          ))}
          {customDates && (
            <Button
              size="sm"
              variant="primary"
              className="native-chip shrink-0 rounded-full"
              aria-label="Reset"
              onClick={() =>
                setFilters((current) => ({ ...current, start: "", end: "" }))
              }
            >
              {[filters.start, filters.end].filter(Boolean).join(" - ")}
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        {scope !== "stem" && <div
          className="native-chip-row flex gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="All media"
        >
          {["", ...types].map((type) => (
            <Button
              key={type || "all"}
              size="sm"
              className="native-chip shrink-0 rounded-full"
              variant={filters.type === type ? "primary" : "default"}
              appearance={filters.type === type ? "solid" : "outline"}
              aria-pressed={filters.type === type}
              onClick={() => setFilters((current) => ({ ...current, type }))}
            >
              {type
                ? getLogTypeLabel(type as ILog["type"]) ?? "Other"
                : "All media"}
            </Button>
          ))}
        </div>}
      </div>
      {scope === "stem" && (
        <StemLogList
          filter={stemFilter}
          selectable
          emptyText={
            filters.search || filters.start || filters.end
              ? "No results for these filters"
              : "No logs yet"
          }
        />
      )}
      {scope !== "stem" && isPending && (
        <div className="space-y-3" role="status" aria-busy="true">
          {[0, 1, 2, 3].map((item) => (
            <SkeletonCard key={item} />
          ))}
        </div>
      )}
      {withStem && stem.query.isError && (
        <QueryError
          error={stem.query.error}
          onRetry={() => void stem.query.refetch()}
          retrying={stem.query.isFetching}
        />
      )}
      {query.isError && (
        <div className="alert alert-error flex flex-col items-start">
          <p>
            {navigator.onLine ? "This screen could not be loaded." : "Offline. You can view data already saved by the app."}
          </p>
          <Button onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {scope !== "stem" && !isPending && !query.isError && !mixed.items.length && (
        <div className="surface p-6 text-center space-y-3">
          <NotebookPen className="mx-auto h-8 w-8 text-base-content/70" />
          <h2 className="font-semibold">
            {filtered ? "No results for these filters" : "No logs yet"}
          </h2>
          {scope === "languages" && <p className="text-sm text-base-content/70">
            Save your first immersion session.
          </p>}
          {filtered ? (
            <Button onClick={resetFilters}>Reset</Button>
          ) : (
            <CreateLogButton
              nativeFrom="/records"
              className="btn btn-primary"
            >
              <Plus className="h-5 w-5" />
              Log your first session
            </CreateLogButton>
          )}
        </div>
      )}
      {scope !== "stem" && !isPending && <div className="space-y-3">
        {stemSelection.chosen.length > 0 && <StemSelectionBar selection={stemSelection} isMixed />}
        {mixed.items.length > 0 && <BulkLogToolbar
          title={scope === "both" ? "Language logs" : undefined}
          isSelecting={isSelecting}
          shownIds={logs.filter((log) => !log.offlineStatus).map((log) => log._id)}
          loadAllIds={async () => {
            const all = await getUserLogsFn(user!.username, {
              page: 1,
              limit: 0,
              search: filters.search || undefined,
              type: (filters.type || undefined) as ILog["type"] | undefined,
              start: filters.start || undefined,
              end: filters.end || undefined,
            });
            return all.filter((log) => !log.offlineStatus).map((log) => log._id);
          }}
          selectedIds={selectedIds}
          setSelectedIds={setSelectedIds}
          scopeKey={JSON.stringify([user?.username, filters])}
        />}
        {mixed.items.map(({ side, item: log }) => (
          side === "second" ? <SelectableStemLog key={log._id} log={log} tree={tree} selection={stemSelection} isSelecting={isSelecting} /> :
          log.offlineStatus ? <LogCard key={log._id} log={log} user={user?.username} /> :
          <SelectableLogRow key={log._id} ids={[log._id]} selectedIds={selectedIds} setSelectedIds={setSelectedIds} isSelecting={isSelecting}>
            <LogCard log={log} user={user?.username} selectionMode={isSelecting} />
          </SelectableLogRow>
        ))}
      </div>}
      {scope !== "stem" && <InfiniteScrollSentinel
        hasNextPage={mixed.loadFirst || mixed.loadSecond}
        isFetchingNextPage={query.isFetchingNextPage || stem.query.isFetchingNextPage}
        onLoadMore={() => {
          if (mixed.loadFirst) void query.fetchNextPage();
          if (mixed.loadSecond) void stem.query.fetchNextPage();
        }}
      />}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Custom dates"
        actions={
          <>
            <Button
              appearance="ghost"
              onClick={() => setDraft({ ...draft, start: "", end: "" })}
            >
              Reset
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setFilters((current) => ({
                  ...current,
                  start: draft.start,
                  end: draft.end,
                }));
                setOpen(false);
              }}
            >
              Apply
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="From">
            <DatePickerInput
              value={draft.start}
              onChange={(start) => setDraft({ ...draft, start })}
              ariaLabel="From"
              max={draft.end || undefined}
            />
          </Field>
          <Field label="Until">
            <DatePickerInput
              value={draft.end}
              onChange={(end) => setDraft({ ...draft, end })}
              ariaLabel="Until"
              min={draft.start || undefined}
            />
          </Field>
        </div>
      </Modal>
    </section>
  );
}
