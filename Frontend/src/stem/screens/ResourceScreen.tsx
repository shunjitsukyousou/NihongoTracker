import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { deleteStemResourceFn, updateStemResourceFn } from '../../api/stemApi';
import ActionMenu from '../../components/ui/ActionMenu';
import { BTN } from '../../components/ui/buttons';
import DropdownSelect from '../../components/ui/DropdownSelect';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useNativeTitle } from '../../native/nativeTitle';
import { confirmDialog } from '../../utils/confirmDialog';
import { isMobileApp } from '../../utils/nativeRuntime';
import { plural } from '../../utils/plural';
import ExerciseGrid from '../components/ExerciseGrid';
import NumberList from '../components/NumberList';
import ResourceCover from '../components/ResourceCover';
import ResourceFormModal from '../components/ResourceFormModal';
import SectionList from '../components/SectionList';
import StartTimerButton from '../components/StartTimerButton';
import StemLogList from '../components/StemLogList';
import TopicChips from '../components/TopicChips';
import WaitingBadge from '../components/WaitingBadge';
import {
  accuracyText,
  KIND_LABELS,
  LEVEL_LABELS,
  minutesText,
  STATUS_LABELS,
  UNIT_LABELS,
} from '../labels';
import { useStemChange, useStemResource, useStemTopics } from '../queries';
import { useDueReviews } from '../useDueReviews';
import { RESOURCE_STATUSES, type ResourceStatus, type StemResourceDetail } from '../types';
import { useAddressFilters } from '../useAddressFilters';

const TABS = [
  { id: 'sections', label: 'Sections' },
  { id: 'exercises', label: 'Exercises' },
  { id: 'logs', label: 'Logs' },
];

export default function ResourceScreen() {
  const { id = '' } = useParams();
  const { data, isError, error, isFetching, refetch } = useStemResource(id);
  useNativeTitle(data?.title);
  if (!data)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <PageLoader />
    );
  return <Resource key={data._id} resource={data} />;
}

function Resource({ resource }: { resource: StemResourceDetail }) {
  const navigate = useNavigate();
  const { state } = useLocation() as { state: { outline?: string } | null };
  const { tree } = useStemTopics();
  const { params, set } = useAddressFilters();
  const tab = TABS.find(({ id }) => id === params.get('tab'))?.id ?? 'sections';
  const [editing, setEditing] = useState(false);
  const setStatus = useStemChange((status: ResourceStatus) =>
    updateStemResourceFn(resource, { status }),
  );
  const { groups } = useDueReviews();
  const remove = useStemChange(() => deleteStemResourceFn(resource), {
    onSuccess: () => navigate('/stem/resources', { replace: true }),
  });

  const askDelete = async () => {
    const confirmed = await confirmDialog(
      'Its logs and exercises stay. You cannot bring the resource back.',
      {
        title: `Delete “${resource.title}”?`,
        destructive: true,
      },
    );
    if (confirmed) remove.mutate(undefined);
  };

  const due = groups.find((group) => group.resourceId === resource._id)?.exercises.length ?? 0;
  const { tried } = resource.exercises;
  const accuracy = accuracyText(resource.exercises);
  const numbers = [
    { label: 'Time', value: minutesText(resource.minutes) },
    { label: 'Exercises', value: String(tried) },
    { label: 'Right first try', value: accuracy ?? '-' },
    { label: 'Logs', value: String(resource.logs) },
  ];
  const facts = [
    KIND_LABELS[resource.kind],
    LEVEL_LABELS[resource.level],
    resource.length &&
      `${resource.length.total} ${plural(resource.length.total, UNIT_LABELS[resource.length.unit].slice(0, -1), UNIT_LABELS[resource.length.unit])}`,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      {!isMobileApp() && (
        <Link
          to="/stem/resources"
          className="inline-flex items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
        >
          <ArrowLeft className="h-4 w-4" />
          Resources
        </Link>
      )}
      <header className="surface p-4 sm:p-6">
        <div className="flex gap-4 sm:gap-6">
          <ResourceCover
            kind={resource.kind}
            image={resource.image}
            className="h-32 w-22 sm:h-44 sm:w-30"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start gap-2">
              <h1 className="min-w-0 flex-1 text-xl font-bold sm:text-2xl break-words">
                {resource.title} <WaitingBadge record={resource} />
              </h1>
              <ActionMenu
                label="Options for the resource"
                title={resource.title}
                actions={[
                  { label: 'Edit', icon: Pencil, onSelect: () => setEditing(true) },
                  {
                    label: 'Delete',
                    icon: Trash2,
                    destructive: true,
                    onSelect: () => void askDelete(),
                  },
                ]}
              />
            </div>
            {resource.authors.length > 0 && (
              <p className="text-base-content/80">{resource.authors.join(', ')}</p>
            )}
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-base-content/70">
              {facts.join(' · ')}
              {resource.link && (
                <a
                  href={resource.link}
                  target="_blank"
                  rel="noreferrer"
                  className="link inline-flex items-center gap-1"
                >
                  Open link
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </p>
            <TopicChips tree={tree} topics={resource.topics} />
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/stem/log?resource=${resource._id}`} className={BTN.actionPrimary}>
                <Pencil className="h-4 w-4" />
                Log
              </Link>
              <StartTimerButton className={BTN.action} start={{ resourceId: resource._id }} />
              {due > 0 && (
                <Link to={`/stem/reviews?resource=${resource._id}`} className={BTN.action}>
                  Review {due}
                </Link>
              )}
              <DropdownSelect
                aria-label="Status"
                className="select-sm"
                value={resource.status}
                disabled={setStatus.isPending}
                onChange={(event) => setStatus.mutate(event.target.value as ResourceStatus)}
              >
                {RESOURCE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </DropdownSelect>
            </div>
          </div>
        </div>
        {resource.logs > 0 && (
          <div className="mt-5">
            <NumberList numbers={numbers} />
          </div>
        )}
      </header>

      <div className="join" role="group" aria-label="Parts of the resource">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={tab === id ? BTN.segmentActive : BTN.segment}
            onClick={() => set('tab', id === 'sections' ? null : id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'sections' && (
        <SectionList resource={resource} tree={tree} unsavedOutline={state?.outline} />
      )}
      {tab === 'exercises' && <ExerciseGrid resource={resource} />}
      {tab === 'logs' && <StemLogList filter={{ resource: resource._id }} />}

      {editing && (
        <ResourceFormModal
          resource={resource}
          onClose={() => setEditing(false)}
          onSaved={() => setEditing(false)}
        />
      )}
    </div>
  );
}
