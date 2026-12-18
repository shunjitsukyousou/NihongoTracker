import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Pencil, Trash2 } from 'lucide-react';
import Button from '../ui/Button';
import Field from '../ui/Field';
import DropdownSelect from '../ui/DropdownSelect';
import { confirmDialog } from '../../utils/confirmDialog';
import { vnRouteLabel } from '../../utils/vnRoutes';
import {
  VN_ROUTE_BADGE,
  VN_ROUTE_TYPES,
  VN_SPOILER_LEVELS,
  type VnRouteActions,
} from '../../hooks/useVnRoutes';
import type { IVnRoute, VnRouteType } from '../../types';

/** Must match `MAX_NAME` in `Server/src/vn_routes.rs`. */
const ROUTE_NAME_MAX_LENGTH = 80;

interface VnRouteControlsProps {
  route: IVnRoute;
  actions: VnRouteActions;
  loggedIn: boolean;
}

/** Route type, the numbers of its logs, and the finish, edit, and delete actions. */
export default function VnRouteControls({ route, actions, loggedIn }: VnRouteControlsProps) {
  const { t, i18n } = useTranslation('media');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: route.name, type: route.type, spoiler: route.spoiler });
  const [nameError, setNameError] = useState<string | null>(null);

  const startEditing = () => {
    setDraft({ name: route.name, type: route.type, spoiler: route.spoiler });
    setNameError(null);
    setEditing(true);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setNameError(t('routes.nameRequired'));
      return;
    }
    actions.update.mutate(
      { route, changes: { ...draft, name } },
      { onSuccess: () => setEditing(false) }
    );
  };

  const removeRoute = async () => {
    const confirmed = await confirmDialog(t('routes.deleteConfirm', { name: vnRouteLabel(route, t) }), {
      destructive: true,
      confirmLabel: t('routes.delete'),
    });
    if (confirmed) actions.remove.mutate(route);
  };

  const stats = route.stats;
  const hours = stats ? Math.floor(stats.time / 60) : 0;
  const minutes = stats ? Math.round(stats.time % 60) : 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={VN_ROUTE_BADGE[route.type]}>{t(`routes.types.${route.type}`)}</span>
        {stats && (
          <span className="text-xs text-base-content/70">
            {t('routes.stats', {
              chars: stats.chars.toLocaleString(i18n.language),
              time: t('routes.statsTime', { hours, minutes }),
              count: stats.logs,
            })}
          </span>
        )}
      </div>

      {loggedIn && !editing && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={route.completedByMe ? 'success' : undefined}
            appearance={route.completedByMe ? 'solid' : 'outline'}
            aria-pressed={route.completedByMe}
            disabled={actions.toggleCompletion.isPending}
            onClick={() => actions.toggleCompletion.mutate(route)}
          >
            <Check className="w-4 h-4" />
            {route.completedByMe ? t('routes.finished') : t('routes.markDone')}
          </Button>
          <Button size="sm" appearance="ghost" onClick={startEditing}>
            <Pencil className="w-4 h-4" />
            {t('routes.edit')}
          </Button>
          <Button
            size="sm"
            appearance="ghost"
            shape="square"
            className="text-error"
            aria-label={t('routes.delete')}
            disabled={actions.remove.isPending}
            onClick={removeRoute}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      )}

      {loggedIn && editing && (
        <form className="flex flex-col gap-2" onSubmit={save} noValidate>
          <Field label={t('routes.name')} error={nameError} required>
            {(id) => (
              <input
                id={id}
                className="input input-sm w-full focus:input-primary"
                maxLength={ROUTE_NAME_MAX_LENGTH}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            )}
          </Field>
          <div className="flex flex-wrap items-end gap-2">
            <DropdownSelect
              className="select select-sm w-40"
              aria-label={t('routes.type')}
              value={draft.type}
              onChange={(event) => setDraft({ ...draft, type: event.target.value as VnRouteType })}
            >
              {VN_ROUTE_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`routes.types.${value}`)}
                </option>
              ))}
            </DropdownSelect>
            <DropdownSelect
              className="select select-sm w-40"
              aria-label={t('routes.spoiler')}
              value={draft.spoiler}
              onChange={(event) => setDraft({ ...draft, spoiler: Number(event.target.value) })}
            >
              {VN_SPOILER_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t(`routes.spoilerLevels.${level}`)}
                </option>
              ))}
            </DropdownSelect>
            <Button size="sm" appearance="ghost" onClick={() => setEditing(false)}>
              {t('routes.cancel')}
            </Button>
            <Button size="sm" variant="primary" type="submit" loading={actions.update.isPending}>
              {t('routes.save')}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
