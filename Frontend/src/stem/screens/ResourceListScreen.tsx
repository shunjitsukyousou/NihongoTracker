import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ListFilter, Pencil, Plus, Search, X } from 'lucide-react';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { isMobileApp } from '../../utils/nativeRuntime';
import { plural } from '../../utils/plural';
import ResourceCover from '../components/ResourceCover';
import ResourceFormModal from '../components/ResourceFormModal';
import TopicChips from '../components/TopicChips';
import TopicSelectModal from '../components/TopicSelectModal';
import { accuracyText, KIND_LABELS, LEVEL_LABELS, minutesText, STATUS_LABELS } from '../labels';
import { useStemResources, useStemTopics } from '../queries';
import { foldName, type TopicTree } from '../topicTree';
import { RESOURCE_KINDS, RESOURCE_STATUSES, type StemResource } from '../types';

/** The filters are in the address, so Back returns to the same list. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const set = (name: string, value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  return {
    status: params.get('status') ?? 'active',
    kind: params.get('kind') ?? 'all',
    topic: params.get('topic'),
    text: params.get('q') ?? '',
    set,
    showAll: () => setParams({ status: 'all' }, { replace: true }),
  };
}

type Filters = ReturnType<typeof useFilters>;

export default function ResourceListScreen() {
  const navigate = useNavigate();
  const { data, isError, error, isFetching, refetch } = useStemResources();
  const { tree } = useStemTopics();
  const filters = useFilters();
  const [adding, setAdding] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const phone = isMobileApp();

  const words = foldName(filters.text);
  const found = data?.filter(
    (resource) =>
      (filters.status === 'all' || resource.status === filters.status) &&
      (filters.kind === 'all' || resource.kind === filters.kind) &&
      (!filters.topic || resource.allTopics.includes(filters.topic)) &&
      (!words || foldName(`${resource.title} ${resource.authors.join(' ')}`).includes(words)),
  );
  const narrowed = filters.status !== 'active' || filters.kind !== 'all' || Boolean(filters.topic);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={phone ? 'sr-only' : 'text-3xl font-bold'}>Resources</h1>
        <div className="flex flex-wrap gap-2">
          <Link to="/stem/log" className={BTN.action}>
            <Pencil className="h-4 w-4" />
            New log
          </Link>
          <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" />
            New resource
          </Button>
        </div>
      </div>

      {Boolean(data?.length) && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="input min-w-48 flex-1 focus-within:input-primary">
            <Search className="h-4 w-4 shrink-0 text-base-content/70" aria-hidden="true" />
            <input
              type="search"
              className="grow"
              placeholder="Filter by title or author"
              aria-label="Filter by title or author"
              value={filters.text}
              onChange={(event) => filters.set('q', event.target.value)}
            />
          </label>
          {phone ? (
            <Button
              appearance={narrowed ? 'solid' : 'outline'}
              variant={narrowed ? 'primary' : 'default'}
              shape="square"
              aria-label="Filters"
              onClick={() => setFiltersOpen(true)}
            >
              <ListFilter className="h-5 w-5" />
            </Button>
          ) : (
            <>
              <StatusFilter filters={filters} />
              <KindFilter filters={filters} />
              <TopicFilter filters={filters} tree={tree} />
            </>
          )}
        </div>
      )}

      {!found && !isError && (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}
      {!found && isError && <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />}
      {found && (
        <ul className="space-y-3">
          {found.map((resource) => (
            <li key={resource._id}>
              <ResourceCard resource={resource} tree={tree} />
            </li>
          ))}
        </ul>
      )}
      {found && !found.length && (
        <div className="surface flex flex-col items-center gap-4 px-4 py-14 text-center">
          {data?.length ? (
            <>
              <p className="text-base-content/70">No resource matches these filters.</p>
              <Button size="sm" onClick={filters.showAll}>
                Clear filters
              </Button>
            </>
          ) : (
            <>
              <p className="text-base-content/70">No resources yet</p>
              <Button variant="primary" onClick={() => setAdding(true)}>
                <Plus className="h-4 w-4" />
                New resource
              </Button>
            </>
          )}
        </div>
      )}

      {filtersOpen && (
        <Modal
          open
          onClose={() => setFiltersOpen(false)}
          title="Filters"
          actions={
            <Button variant="primary" onClick={() => setFiltersOpen(false)}>
              Done
            </Button>
          }
        >
          <Field label="Status">
            <StatusFilter filters={filters} className="w-full" />
          </Field>
          <Field label="Kind">
            <KindFilter filters={filters} className="w-full" />
          </Field>
          <Field label="Topic">
            <TopicFilter filters={filters} tree={tree} />
          </Field>
        </Modal>
      )}
      {adding && (
        <ResourceFormModal
          onClose={() => setAdding(false)}
          onSaved={(id, outline) => navigate(`/stem/resources/${id}`, { state: outline ? { outline } : undefined })}
        />
      )}
    </div>
  );
}

function StatusFilter({ filters, className = '' }: { filters: Filters; className?: string }) {
  return (
    <DropdownSelect
      aria-label="Status"
      className={className}
      value={filters.status}
      onChange={(event) => filters.set('status', event.target.value === 'active' ? null : event.target.value)}
    >
      <option value="all">All statuses</option>
      {RESOURCE_STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]}
        </option>
      ))}
    </DropdownSelect>
  );
}

function KindFilter({ filters, className = '' }: { filters: Filters; className?: string }) {
  return (
    <DropdownSelect
      aria-label="Kind"
      className={className}
      value={filters.kind}
      onChange={(event) => filters.set('kind', event.target.value === 'all' ? null : event.target.value)}
    >
      <option value="all">All kinds</option>
      {RESOURCE_KINDS.map((kind) => (
        <option key={kind} value={kind}>
          {KIND_LABELS[kind]}
        </option>
      ))}
    </DropdownSelect>
  );
}

function TopicFilter({ filters, tree }: { filters: Filters; tree: TopicTree }) {
  const [open, setOpen] = useState(false);
  const name = filters.topic ? tree.get(filters.topic)?.name : undefined;
  return (
    <div className="join max-w-full">
      <button
        type="button"
        className="join-item btn btn-outline min-w-0 flex-1"
        aria-label={name ? `Topic: ${name}` : 'Topic'}
        onClick={() => setOpen(true)}
      >
        <span className="max-w-48 truncate">{name ?? 'All topics'}</span>
      </button>
      {filters.topic && (
        <button
          type="button"
          className="join-item btn btn-outline btn-square"
          aria-label="Clear the topic"
          onClick={() => filters.set('topic', null)}
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {open && (
        <TopicSelectModal
          title="Topic"
          single
          selected={filters.topic ? [filters.topic] : []}
          noneLabel="All topics"
          onSelect={([topic]) => {
            filters.set('topic', topic ?? null);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function ResourceCard({ resource, tree }: { resource: StemResource; tree: TopicTree }) {
  const { formatRelativeDate } = useDateFormatting();
  const accuracy = accuracyText(resource.exercises);
  const { tried } = resource.exercises;
  const numbers = [
    resource.minutes ? minutesText(resource.minutes) : null,
    tried ? `${tried} ${plural(tried, 'exercise', 'exercises')}, ${accuracy} right first try` : null,
    resource.lastLogAt ? `last log: ${formatRelativeDate(resource.lastLogAt)}` : null,
  ].filter(Boolean);
  return (
    <div className="surface relative flex gap-4 p-4 transition-colors hover:border-primary/50">
      <ResourceCover kind={resource.kind} image={resource.image} className="h-24 w-16" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-start justify-between gap-x-3">
          <h2 className="min-w-0 font-semibold break-words">
            {/* The link covers the card, so the whole card opens the resource. */}
            <Link to={`/stem/resources/${resource._id}`} className="after:absolute after:inset-0">
              {resource.title}
            </Link>
          </h2>
          <span className="text-sm text-base-content/70">
            {KIND_LABELS[resource.kind]} · {LEVEL_LABELS[resource.level]}
            {resource.status !== 'active' && ` · ${STATUS_LABELS[resource.status]}`}
          </span>
        </div>
        {resource.authors.length > 0 && (
          <p className="truncate text-sm text-base-content/70">{resource.authors.join(', ')}</p>
        )}
        <TopicChips tree={tree} topics={resource.topics} />
        {numbers.length > 0 && <p className="text-sm text-base-content/80">{numbers.join(' · ')}</p>}
      </div>
      <Link
        to={`/stem/log?resource=${resource._id}`}
        className="btn btn-sm relative z-10 self-end"
        aria-label={`Log ${resource.title}`}
      >
        Log
      </Link>
    </div>
  );
}
