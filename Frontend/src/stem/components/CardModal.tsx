import { useRef, useState } from 'react';
import { addStemCardFn, updateStemCardFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import { MathPreview } from '../../components/ui/MathText';
import Modal from '../../components/ui/Modal';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { newOperationId } from '../../utils/operationId';
import { useStemChange } from '../queries';
import type { StemCard } from '../types';
import TopicPicker from './TopicPicker';

const MAX_QUESTION = 300;

type Draft = Pick<StemCard, 'question' | 'answer' | 'topics'>;

/** Adds a formula card, or changes `card`. A new card starts with `topics`. */
export default function CardModal({ card, topics, onClose }: {
  card?: Draft & { _id: string };
  topics: string[];
  onClose: () => void;
}) {
  const [first, setFirst] = useState<Draft>(card ?? { question: '', answer: '', topics });
  const [draft, setDraft] = useState(first);
  const [key, setKey] = useState(newOperationId);
  const [tried, setTried] = useState(false);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const change = (fields: Partial<Draft>) => setDraft((current) => ({ ...current, ...fields }));

  /** `another` leaves the form open for the next card. */
  const save = useStemChange(
    async (another: boolean) => {
      await (card ? updateStemCardFn(card._id, draft) : addStemCardFn(draft, key));
      return another;
    },
    {
      showsError: true,
      onSuccess: (another) => {
        if (!another) return onClose();
        const next = { question: '', answer: '', topics: draft.topics };
        setFirst(next);
        setDraft(next);
        setKey(newOperationId());
        setTried(false);
        questionRef.current?.focus();
      },
    },
  );
  const errors = {
    question: draft.question.trim() ? undefined : 'Write a question.',
    answer: draft.answer.trim() ? undefined : 'Write an answer.',
    topics: draft.topics.length ? undefined : 'Select a topic.',
  };
  const submit = (another = false) => {
    setTried(true);
    if (!save.isPending && !Object.values(errors).some(Boolean)) save.mutate(another);
  };
  const isDirty = JSON.stringify([draft.question, draft.answer, draft.topics]) !== JSON.stringify([first.question, first.answer, first.topics]);
  const close = async () => {
    if (save.isPending) return;
    if (!isDirty || (await confirmDialog('Discard your changes?', { destructive: true, confirmLabel: 'Discard' }))) onClose();
  };
  return (
    <Modal
      open
      size="lg"
      onClose={() => void close()}
      title={card ? 'Edit card' : 'New card'}
      actions={
        <>
          <Button appearance="ghost" onClick={() => void close()}>
            Cancel
          </Button>
          {!card && (
            <Button disabled={save.isPending} onClick={() => submit(true)}>
              Save and add another
            </Button>
          )}
          <Button variant="primary" loading={save.isPending} onClick={() => submit()}>
            Save
          </Button>
        </>
      }
    >
      <UnsavedChangesGuard dirty={isDirty} />
      <Field label="Question" error={tried ? errors.question : undefined}>
        {(id) => (
          <textarea
            id={id}
            ref={questionRef}
            rows={2}
            maxLength={MAX_QUESTION}
            className="textarea w-full focus:textarea-primary"
            value={draft.question}
            onChange={(event) => change({ question: event.target.value })}
          />
        )}
      </Field>
      <MathPreview text={draft.question} />
      <Field label="Answer" hint={'Write a formula in LaTeX: $\\frac{a}{b}$.'} error={tried ? errors.answer : undefined}>
        {(id) => (
          <textarea
            id={id}
            rows={4}
            className="textarea w-full focus:textarea-primary"
            value={draft.answer}
            onChange={(event) => change({ answer: event.target.value })}
          />
        )}
      </Field>
      <MathPreview text={draft.answer} />
      <Field label="Topics" error={tried ? errors.topics : undefined}>
        <TopicPicker topics={draft.topics} onChange={(ids) => change({ topics: ids })} />
      </Field>
      {save.error && (
        <p role="alert" className="text-sm text-error">
          {getApiErrorMessage(save.error)}
        </p>
      )}
    </Modal>
  );
}
