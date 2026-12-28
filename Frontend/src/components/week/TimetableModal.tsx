import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { saveTimetableFn, type PlannedItem } from '../../api/studyApi';
import { getImmersionForecastsFn } from '../../api/trackerApi';
import { minutesText } from '../../stem/labels';
import { useStemGoals, useStemTopics } from '../../stem/queries';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { titleLang } from '../../utils/mediaTitle';
import { dayText } from '../../utils/period';
import { daysText, itemName, itemType, planOffers, type Offer } from '../../utils/timetable';
import Button from '../ui/Button';
import { BTN } from '../ui/buttons';
import Modal from '../ui/Modal';
import PlanItemForm from './PlanItemForm';
import ItemDot from './ItemDot';

const EACH_DAY = [0, 1, 2, 3, 4, 5, 6];

/** Changes the plan of the days. Each change saves the plan from today on. */
export default function TimetableModal({ plan, onClose }: { plan: PlannedItem[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const weekStartsOn = useUserDataStore((state) => state.user?.settings?.weekStartsOn) ?? 1;
  const { tree } = useStemTopics();
  const { data: goals = [] } = useStemGoals();
  const { data: planner } = useQuery({ queryKey: ['immersionForecasts'], queryFn: getImmersionForecastsFn, meta: { silentError: true } });
  /** The item in the form. A new one has no ID yet, and `null` shows the list. */
  const [open, setOpen] = useState<Partial<PlannedItem> | null>(plan.length ? null : {});
  const save = useMutation({
    mutationFn: saveTimetableFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['study', 'timetable'] });
      setOpen(null);
    },
  });
  const offers = planOffers(planner?.forecasts ?? [], goals, (id) => tree.get(id)?.name, plan);
  const error = save.error && (
    <p role="alert" className="mt-3 text-sm text-error">
      {getApiErrorMessage(save.error)}
    </p>
  );
  const show = (item: Partial<PlannedItem> | null) => {
    save.reset();
    setOpen(item);
  };

  if (open)
    return (
      <Modal
        open
        onClose={onClose}
        title={open.id ? 'Edit the plan' : 'Add to the timetable'}
        size="sm"
        actions={
          <>
            {plan.length > 0 && (
              <Button appearance="ghost" className="mr-auto" onClick={() => show(null)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
            )}
            <Button type="submit" form="plan-item-form" variant="primary" loading={save.isPending}>
              Save
            </Button>
          </>
        }
      >
        {!open.id && <Offers offers={offers} onSelect={(offer) => show({ ...offer.item, days: EACH_DAY })} />}
        <PlanItemForm
          // An offer fills the form again.
          key={JSON.stringify(open)}
          item={open}
          weekStartsOn={weekStartsOn}
          onSave={(item) => {
            if (save.isPending) return;
            save.mutate(open.id ? plan.map((other) => (other.id === open.id ? { ...item, id: open.id } : other)) : [...plan, item]);
          }}
        />
        {error}
      </Modal>
    );

  return (
    <Modal
      open
      onClose={onClose}
      title="Timetable"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" onClick={() => show({})}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </>
      }
    >
      <p className="text-sm text-base-content/70">A change counts from today. The days before keep their plan.</p>
      <ul className="divide-y divide-base-300">
        {plan.map((item) => (
          <li key={item.id} aria-label={itemName(item)} className="flex items-center gap-3 py-2.5">
            <ItemDot item={item} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium break-words" lang={titleLang(item.media)}>
                {itemName(item)}
              </span>
              <span className="block text-sm text-base-content/70">
                {[itemType(item), minutesText(item.minutes), daysText(item.days, weekStartsOn)].filter(Boolean).join(' · ')}
              </span>
            </span>
            <button type="button" className={BTN.icon} aria-label={`Edit ${itemName(item)}`} onClick={() => show(item)}>
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={BTN.icon}
              aria-label={`Remove ${itemName(item)}`}
              disabled={save.isPending}
              onClick={() => save.mutate(plan.filter((other) => other.id !== item.id))}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {error}
    </Modal>
  );
}

/** The daily amounts that the plans with a date need. */
function Offers({ offers, onSelect }: { offers: Offer[]; onSelect: (offer: Offer) => void }) {
  if (!offers.length) return null;
  return (
    <div className="mb-4 space-y-2">
      <h4 className="text-sm font-semibold">From your plans with a date</h4>
      <ul className="flex flex-wrap gap-2" aria-label="Plans with a date">
        {offers.map((offer) => (
          <li key={offer.key} className="max-w-full">
            <Button size="sm" className="h-auto max-w-full py-1 text-left font-normal" onClick={() => onSelect(offer)}>
              <span className="min-w-0 break-words">
                <span className="font-medium">{offer.name}</span>: {minutesText(offer.item.minutes)} a day until {dayText(offer.until)}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
