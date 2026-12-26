import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { startStemTimer } from '../../store/sessionTimer';
import { useUserDataStore } from '../../store/userData';
import { MAX_NUMBER, whole } from '../logForm';
import { nextNumber } from '../problemTimer';
import { useStemResource, useStemResources, useStemTopics } from '../queries';
import { parseTarget, readAmount, savedTarget, saveTarget, TARGET_LABELS, TARGET_LIMITS, targetFor, type TargetKind } from '../../utils/sessionTarget';
import TopicChips from './TopicChips';
import TopicSelectModal from './TopicSelectModal';

export interface TimerStart {
  resourceId?: string | null;
  sectionId?: string | null;
  topicId?: string | null;
}

/** Asks what the problems belong to. Every field can stay empty. */
export default function StartTimerModal({ start, onClose }: { start: TimerStart; onClose: () => void }) {
  const navigate = useNavigate();
  const userId = useUserDataStore((store) => store.user?._id);
  const [resourceId, setResource] = useState(start.resourceId ?? null);
  const [sectionId, setSection] = useState(start.sectionId ?? null);
  const [topicId, setTopic] = useState(start.topicId ?? null);
  // Null follows the last number of the section.
  const [number, setNumber] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [topicOpen, setTopicOpen] = useState(false);
  // A target that already waits for a session shows here.
  const [waiting] = useState(() => targetFor(parseTarget(savedTarget()), { session: null, amounts: { minutes: 0, exercises: 0 } }));
  const [targetKind, setTargetKind] = useState<TargetKind | ''>(waiting?.kind ?? '');
  const [targetText, setTargetText] = useState(waiting ? String(waiting.amount) : '');
  const [targetError, setTargetError] = useState<string>();
  const { tree } = useStemTopics();
  const { data: resources = [] } = useStemResources();
  const { data: detail = null } = useStemResource(resourceId ?? '', Boolean(resourceId));
  const shownNumber = number ?? (resourceId && !detail ? '' : String(nextNumber(detail, sectionId)));

  const begin = () => {
    const first = resourceId ? whole(shownNumber, MAX_NUMBER) : 1;
    if (!first) {
      setError(`Enter a number from 1 to ${MAX_NUMBER}.`);
      return;
    }
    const amount = targetKind ? readAmount(targetKind, targetText) : null;
    if (targetKind && !amount) {
      setTargetError(`Enter a number from 1 to ${TARGET_LIMITS[targetKind]}.`);
      return;
    }
    if (!userId) return;
    const timer = startStemTimer({
      userId,
      title: resources.find((other) => other._id === resourceId)?.title ?? '',
      resourceId,
      sectionId,
      sectionName: detail?.sections.find((section) => section._id === sectionId)?.name ?? null,
      topicId,
      number: first,
    });
    if (targetKind && amount && timer) saveTarget({ kind: targetKind, amount, session: `timer:${timer.startedAt}` });
    else if (waiting) saveTarget(null);
    onClose();
    navigate('/stem/session');
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Start timer"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => begin()}>
            Start
          </Button>
        </>
      }
    >
      <Field label="Resource">
        <DropdownSelect
          aria-label="Resource"
          className="w-full"
          value={resourceId ?? ''}
          onChange={(event) => {
            setResource(event.target.value || null);
            setSection(null);
            setNumber(null);
          }}
        >
          <option value="">None</option>
          {resources.map((other) => (
            <option key={other._id} value={other._id}>
              {other.title}
            </option>
          ))}
        </DropdownSelect>
      </Field>
      {detail && detail.sections.length > 0 && (
        <Field label="Section">
          <DropdownSelect
            aria-label="Section"
            className="w-full"
            value={sectionId ?? ''}
            onChange={(event) => {
              setSection(event.target.value || null);
              setNumber(null);
            }}
          >
            <option value="">None</option>
            {detail.sections.map((section) => (
              <option key={section._id} value={section._id}>
                {section.name}
              </option>
            ))}
          </DropdownSelect>
        </Field>
      )}
      <Field label="Topic">
        <div className="flex flex-wrap items-center gap-2">
          <TopicChips tree={tree} topics={topicId ? [topicId] : []} onRemove={() => setTopic(null)} />
          <Button size="sm" onClick={() => setTopicOpen(true)}>
            {topicId ? 'Change' : 'Select a topic'}
          </Button>
        </div>
      </Field>
      {resourceId && (
        <Field label="First exercise" error={error}>
          {(id) => (
            <input
              id={id}
              inputMode="numeric"
              className="input w-24 focus:input-primary"
              value={shownNumber}
              onChange={(event) => {
                setNumber(event.target.value);
                setError(undefined);
              }}
            />
          )}
        </Field>
      )}
      <Field label="Target" error={targetError}>
        <div className="flex gap-2">
          <DropdownSelect
            aria-label="Target"
            className="min-w-0 flex-1"
            value={targetKind}
            onChange={(event) => {
              setTargetKind(event.target.value as TargetKind | '');
              setTargetError(undefined);
            }}
          >
            <option value="">None</option>
            <option value="minutes">{TARGET_LABELS.minutes}</option>
            <option value="exercises">{TARGET_LABELS.exercises}</option>
          </DropdownSelect>
          {targetKind && (
            <input
              inputMode="numeric"
              aria-label={`Target in ${TARGET_LABELS[targetKind].toLowerCase()}`}
              className="input w-24 focus:input-primary"
              value={targetText}
              onChange={(event) => {
                setTargetText(event.target.value);
                setTargetError(undefined);
              }}
            />
          )}
        </div>
      </Field>
      {topicOpen && (
        <TopicSelectModal
          title="Topic"
          single
          allowNew
          onSelect={([id]) => {
            setTopic(id ?? null);
            setTopicOpen(false);
          }}
          onClose={() => setTopicOpen(false)}
        />
      )}
    </Modal>
  );
}
