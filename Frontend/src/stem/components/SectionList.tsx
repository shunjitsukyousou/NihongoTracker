import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpDown, ListPlus, Network, NotebookPen, Pencil, Plus, Timer, Trash2 } from 'lucide-react';
import { addStemSectionsFn, deleteStemSectionFn, updateStemSectionFn } from '../../api/stemApi';
import ActionMenu from '../../components/ui/ActionMenu';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { accuracyText, minutesText, SECTION_STATUS_LABELS } from '../labels';
import { useStemChange, useStemSkills } from '../queries';
import { lowestSections } from '../sections';
import type { TopicTree } from '../topicTree';
import { useStartTimer } from '../useStartTimer';
import { SECTION_STATUSES, type SectionStatus, type StemResourceDetail, type StemSection } from '../types';
import OutlineField from './OutlineField';
import SectionModal from './SectionModal';
import SectionOrder from './SectionOrder';
import TopicChips from './TopicChips';

type Dialog = { kind: 'section'; section?: StemSection; chapter?: string } | { kind: 'bulk'; outline: string };

/** The sections of a resource, and the ways to change them. */
export default function SectionList({
  resource,
  tree,
  unsavedOutline,
}: {
  resource: StemResourceDetail;
  tree: TopicTree;
  /** A table of contents that the server did not save with a new resource. */
  unsavedOutline?: string;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(unsavedOutline && !resource.sections.length ? { kind: 'bulk', outline: unsavedOutline } : null);
  const navigate = useNavigate();
  const [ordering, setOrdering] = useState(false);
  const setStatus = useStemChange((input: { section: StemSection; status: SectionStatus }) =>
    updateStemSectionFn(input.section, { status: input.status }),
  );
  const remove = useStemChange(deleteStemSectionFn);
  const { sections } = resource;
  const timer = useStartTimer();
  const skills = useStemSkills(sections.length > 0);
  const unmatched = skills.data
    ? lowestSections(sections).filter((section) => !section.topics.some((topic) => skills.map.get(topic))).length
    : 0;

  const askDelete = async (section: StemSection) => {
    const lower = sections.some((other) => other.parent === section._id);
    const message = lower
      ? 'Its logs and exercises stay. Its sections become chapters.'
      : 'Its logs and exercises stay.';
    if (await confirmDialog(message, { title: `Delete “${section.name}”?`, destructive: true })) remove.mutate(section);
  };

  return (
    <section className="space-y-3" aria-labelledby="stem-sections">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="stem-sections" className="text-xl font-semibold">
          Sections
        </h2>
        {!ordering && sections.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {unmatched > 0 && (
              <Button size="sm" onClick={() => navigate(`/stem/resources/${resource._id}/skills`)}>
                <Network className="h-4 w-4" />
                Match skills ({unmatched})
              </Button>
            )}
            {sections.length > 1 && (
              <Button size="sm" appearance="ghost" onClick={() => setOrdering(true)}>
                <ArrowUpDown className="h-4 w-4" />
                Reorder
              </Button>
            )}
            <Button size="sm" onClick={() => setDialog({ kind: 'bulk', outline: '' })}>
              <ListPlus className="h-4 w-4" />
              Bulk add
            </Button>
            <Button size="sm" onClick={() => setDialog({ kind: 'section' })}>
              <Plus className="h-4 w-4" />
              Section
            </Button>
          </div>
        )}
      </div>

      {ordering ? (
        <SectionOrder resource={resource} onClose={() => setOrdering(false)} />
      ) : sections.length ? (
        <ul className="surface divide-y divide-base-300/60">
          {sections.map((section) => (
            <SectionRow
              key={section._id}
              section={section}
              tree={tree}
              onStatus={(status) => setStatus.mutate({ section, status })}
              onLog={() => navigate(`/stem/log?resource=${resource._id}&section=${section._id}`)}
              timerLabel={timer.label}
              onTimer={() => timer.open({ resourceId: resource._id, sectionId: section._id })}
              onEdit={() => setDialog({ kind: 'section', section })}
              onAddBelow={section.parent ? undefined : () => setDialog({ kind: 'section', chapter: section._id })}
              onDelete={() => void askDelete(section)}
            />
          ))}
        </ul>
      ) : (
        <div className="surface flex flex-col items-center gap-4 px-4 py-12 text-center">
          <p className="text-base-content/70">No sections yet</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => setDialog({ kind: 'bulk', outline: '' })}>
              <ListPlus className="h-4 w-4" />
              Paste a table of contents
            </Button>
            <Button onClick={() => setDialog({ kind: 'section' })}>
              <Plus className="h-4 w-4" />
              Section
            </Button>
          </div>
        </div>
      )}

      {timer.dialog}
      {dialog?.kind === 'section' && (
        <SectionModal
          resource={resource}
          section={dialog.section}
          chapter={dialog.chapter}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'bulk' && (
        <BulkSectionsModal resourceId={resource._id} start={dialog.outline} onClose={() => setDialog(null)} />
      )}
    </section>
  );
}

function SectionRow({
  section,
  tree,
  onStatus,
  onLog,
  timerLabel,
  onTimer,
  onEdit,
  onAddBelow,
  onDelete,
}: {
  section: StemSection;
  tree: TopicTree;
  onStatus: (status: SectionStatus) => void;
  onLog: () => void;
  timerLabel: string;
  onTimer: () => void;
  onEdit: () => void;
  onAddBelow?: () => void;
  onDelete: () => void;
}) {
  const { pages, exercises, minutes } = section;
  const accuracy = accuracyText(exercises);
  const numbers = [
    pages && (pages.from === pages.to ? `p. ${pages.from}` : `p. ${pages.from} to ${pages.to}`),
    exercises.count ? `${exercises.tried} of ${exercises.count} exercises` : null,
    accuracy && `${accuracy} right first try`,
    minutes ? minutesText(minutes) : null,
  ].filter(Boolean);
  return (
    <li className={section.parent ? 'flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pr-2 pl-8' : 'flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 pr-2 pl-4'}>
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <h3 className={section.parent ? 'text-sm break-words' : 'font-semibold break-words'}>
          {section.name}
        </h3>
        {numbers.length > 0 && <p className="text-xs text-base-content/70 tabular-nums">{numbers.join(' · ')}</p>}
        <TopicChips tree={tree} topics={section.topics} />
      </div>
      <div className="flex items-center gap-1">
        <DropdownSelect
          aria-label={`Status of ${section.name}`}
          className={section.status === 'done' ? 'select-sm text-success' : 'select-sm'}
          value={section.status}
          onChange={(event) => onStatus(event.target.value as SectionStatus)}
        >
          {SECTION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {SECTION_STATUS_LABELS[status]}
            </option>
          ))}
        </DropdownSelect>
        <ActionMenu
          label={`Options for ${section.name}`}
          actions={[
            { label: 'Log', icon: NotebookPen, onSelect: onLog },
            { label: timerLabel, icon: Timer, onSelect: onTimer },
            { label: 'Edit', icon: Pencil, onSelect: onEdit },
            ...(onAddBelow ? [{ label: 'Add section below', icon: Plus, onSelect: onAddBelow }] : []),
            { label: 'Delete', icon: Trash2, destructive: true, onSelect: onDelete },
          ]}
        />
      </div>
    </li>
  );
}

function BulkSectionsModal({ resourceId, start, onClose }: { resourceId: string; start: string; onClose: () => void }) {
  const [text, setText] = useState(start);
  const [empty, setEmpty] = useState(false);
  const save = useStemChange(() => addStemSectionsFn(resourceId, text), { showsError: true, onSuccess: onClose });
  const error = empty ? 'Enter at least one section.' : save.error ? getApiErrorMessage(save.error) : undefined;
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Add sections"
      dismissable={!text.trim()}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={save.isPending}
            onClick={() => {
              setEmpty(!text.trim());
              if (text.trim()) save.mutate(undefined);
            }}
          >
            Add sections
          </Button>
        </>
      }
    >
      <OutlineField
        label="Table of contents"
        value={text}
        error={error}
        onChange={(value) => {
          setText(value);
          setEmpty(false);
        }}
      />
    </Modal>
  );
}
