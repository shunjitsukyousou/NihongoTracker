import Spinner from '../ui/Spinner';
import QueryError from '../ui/QueryError';
import DropdownSelect from '../ui/DropdownSelect';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { Info } from 'lucide-react';
import {
  getCustomizationFn,
  updateCustomizationFn,
} from '../../api/trackerApi';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { getAchievementName } from '../../utils/achievementText';
import {
  ACCENT_PRESET_COLORS,
  getHeatmapCellColor,
  getProfileAccentStyle,
  getSignatureStatText,
  resolveAccentColor,
} from '../../utils/customization';
import { DEFAULT_CONSTELLATION_COLOR } from '../../utils/constellationColors';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import BannerEffectOverlay from '../BannerEffectOverlay';
import AvatarFrameDecoration from '../AvatarFrame';
import UserAvatar from '../UserAvatar';
import Field from '../ui/Field';
import UnsavedChangesGuard from '../UnsavedChangesGuard';
import type { IUserCustomization } from '../../types';
import { displayNameOf } from '../../utils/displayName';

const AVATAR_FRAME_LABELS = {
  none: 'None',
  petals: 'Petals',
  starlight: 'Starlight',
  fireflies: 'Fireflies',
  constellations: 'Constellations',
};

const SIGNATURE_STAT_LABELS = {
  chars: 'Characters read',
  hours: 'Total hours',
  logs: 'Logs',
  xp: 'Total XP',
  none: 'None',
  streak: 'Current streak',
  level: 'Level',
};

const PROFILE_ACCENT_LABELS = {
  custom: 'Custom',
  sakura: 'Sakura',
  default: 'Theme',
  ocean: 'Ocean',
  forest: 'Forest',
  retro: 'Retro',
  mono: 'Monochrome',
};

const BANNER_EFFECT_LABELS = {
  none: 'None',
  sakura: 'Sakura petals',
  fireflies: 'Fireflies',
  snow: 'Snow',
  stars: 'Stars',
};

const DEFAULT_ACCENT_COLOR = '#7c3aed';

/**
 * Settings › Customization.
 *
 * The choices come from `GET /users/me/customization`.
 */
export default function CustomizationSettings() {
  const [edited, setEdited] = useState(false);
  const queryClient = useQueryClient();
  const { user, setUser } = useUserDataStore();
  const prefersReducedMotion = useReducedMotion();

  const { data, isLoading, refetch, error, isFetching } = useQuery({
    queryKey: ['customization'],
    queryFn: getCustomizationFn,
  });

  const [draft, setDraft] = useState<IUserCustomization>({});

  useEffect(() => {
    if (data?.customization) {
      setDraft({
        avatarFrame: data.customization.avatarFrame ?? 'none',
        frameColor1: data.customization.frameColor1 ?? '',
        profileAccent: data.customization.profileAccent ?? 'default',
        accentColor: data.customization.accentColor ?? '',
        signatureStat: data.customization.signatureStat ?? 'none',
        equippedTitle: data.customization.equippedTitle ?? '',
        bannerEffect: data.customization.bannerEffect ?? 'none',
      });
    }
  }, [data?.customization]);

  const { mutate: save, isPending } = useMutation({
    mutationFn: updateCustomizationFn,
    onSuccess: (result) => {
      setEdited(false);
      toast.success('Customization updated');
      if (user) {
        setUser({ ...user, customization: result.customization });
      }
      void queryClient.invalidateQueries({ queryKey: ['customization'] });
      void queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] === 'user',
      });
    },
    onError: (error) => {
      toast.error(
        error instanceof AxiosError
          ? getApiErrorMessage(error)
          : 'An error occurred'
      );
    },
  });

  const options = data?.options;

  const equippedTitleName = draft.equippedTitle
    ? getAchievementName({ key: draft.equippedTitle })
    : '';

  const previewSignature = getSignatureStatText(
    draft.signatureStat,
    draft.signatureStat && draft.signatureStat !== 'none'
      ? data?.signatureValues?.[draft.signatureStat]
      : null
  );

  const titleOptions = useMemo(() => {
    if (!options?.titles) return [];
    return options.titles
      .map((title) => ({
        key: title.key,
        label: getAchievementName({ key: title.key }) || title.key,
        rarity: title.rarity,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [options?.titles]);

  function optionButton(
    value: string,
    label: string,
    selected: boolean,
    onSelect: () => void,
    preview?: React.ReactNode
  ) {
    return (
      <button
        key={value}
        type="button"
        onClick={onSelect}
        className={`btn h-auto min-h-16 flex-col gap-1 py-2 normal-case ${
          selected ? 'btn-primary' : 'btn-outline'
        }`}
      >
        {preview}
        <span className="text-xs font-medium">{label}</span>
      </button>
    );
  }

  if (!isLoading && !options && error) {
    return (
      <QueryError
        error={error}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }
  if (isLoading || !options) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6" onChangeCapture={() => setEdited(true)} onClickCapture={(e) => { if ((e.target as HTMLElement).closest('button')) setEdited(true); }}><UnsavedChangesGuard dirty={edited} />
      {prefersReducedMotion && (
        <div className="alert alert-info">
          <Info className="h-5 w-5 shrink-0" />
          <div>
            <h3 className="font-semibold">
              Animations are paused on your device
            </h3>
            <p className="text-sm">Your system has "reduce motion" turned on, so animated cosmetics (avatar frames, banner particles) are shown still instead of moving. Everyone else sees them animate.</p>
          </div>
        </div>
      )}

      <div className="card surface">
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Preview
          </h2>

          <div
            className="relative mt-3 h-40 w-full overflow-hidden rounded-lg bg-linear-to-br from-primary/40 to-secondary/40 bg-cover bg-center"
            style={
              user?.banner
                ? { backgroundImage: `url(${user.banner})` }
                : undefined
            }
          >
            <BannerEffectOverlay
              effect={draft.bannerEffect}
              seed={user?.username ?? 'preview'}
            />
            <div className="relative z-[1] flex h-full flex-col justify-end bg-linear-to-t from-black/60 to-40% p-4">
              <div className="flex items-end gap-3">
                <UserAvatar
                  username={user?.username}
                  avatar={user?.avatar}
                  alt=""
                  frame={draft.avatarFrame}
                  customization={draft}
                  containerClassName="w-16 h-16 rounded-full"
                  textClassName="font-semibold"
                />
                <div className="pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xl font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]">
                      {displayNameOf(user)}
                    </span>
                    {equippedTitleName && (
                      <span className="badge badge-outline badge-sm border-white/40 bg-black/30 text-white backdrop-blur-sm">
                        {equippedTitleName}
                      </span>
                    )}
                  </div>
                  {previewSignature && (
                    <p className="text-sm text-white/80 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]">
                      {previewSignature}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <CustomizationGroup>
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Avatar frame
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {options.avatarFrames.map((option) =>
              optionButton(
                option,
                AVATAR_FRAME_LABELS[option],
                (draft.avatarFrame ?? 'none') === option,
                () =>
                  setDraft((prev) => ({ ...prev, avatarFrame: option })),
                <span className="flex h-16 w-16 items-center justify-center">
                  <AvatarFrameDecoration
                    frame={option}
                    customization={draft}
                    preview
                  >
                    <span className="block h-10 w-10 rounded-full bg-base-300" />
                  </AvatarFrameDecoration>
                </span>,
              ),
            )}
          </div>
          {draft.avatarFrame === 'constellations' && (
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <Field
                className="gap-0 p-0 [&>.fieldset-legend]:mb-1 [&>.fieldset-legend]:p-0 [&>.fieldset-legend]:font-normal"
                label="Star color"
              >
                {(id) => (
                  <input
                    id={id}
                    type="color"
                    className="h-10 w-20 cursor-pointer surface"
                    value={draft.frameColor1 || DEFAULT_CONSTELLATION_COLOR}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        frameColor1: event.target.value,
                      }))
                    }
                  />
                )}
              </Field>
              <button
                type="button"
                className="btn btn-ghost btn-sm self-end"
                onClick={() =>
                  setDraft((prev) => ({ ...prev, frameColor1: '' }))
                }
              >
                Use default color
              </button>
            </div>
          )}
        </div>
      </CustomizationGroup>

      <CustomizationGroup>
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">Equipped title</h2>
          {titleOptions.length === 0 ? (
            <p className="mt-3 text-sm text-base-content/70">
              Unlock achievements to earn titles you can wear next to your name.
            </p>
          ) : (
            <DropdownSelect
              className="select mt-3 w-full max-w-md"
              value={draft.equippedTitle ?? ''}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  equippedTitle: event.target.value,
                }))
              }
            >
              <option value="">No title</option>
              {titleOptions.map((title) => (
                <option key={title.key} value={title.key}>
                  {title.label}
                </option>
              ))}
            </DropdownSelect>
          )}
        </div>
      </CustomizationGroup>

      <CustomizationGroup>
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Signature stat
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {options.signatureStats.map((option) =>
              optionButton(
                option,
                SIGNATURE_STAT_LABELS[option],
                (draft.signatureStat ?? 'none') === option,
                () =>
                  setDraft((prev) => ({
                    ...prev,
                    signatureStat: option,
                  })),
              ),
            )}
          </div>
        </div>
      </CustomizationGroup>

      <CustomizationGroup>
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Profile accent
          </h2>
          <p className="text-sm text-base-content/70">
            Recolors your whole profile page: heatmap, progress bars, buttons and highlights.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {options.profileAccents.map((option) =>
              optionButton(
                option,
                PROFILE_ACCENT_LABELS[option],
                (draft.profileAccent ?? 'default') === option,
                () =>
                  setDraft((prev) => ({
                    ...prev,
                    profileAccent: option,
                    // Picking "custom" with no color yet would be rejected by
                    // the API, so seed one the moment it is selected.
                    accentColor:
                      option === 'custom'
                        ? prev.accentColor || DEFAULT_ACCENT_COLOR
                        : prev.accentColor,
                  })),
                <span className="flex gap-1">
                  {[1, 2, 3, 4].map((level) => (
                    <span
                      key={level}
                      className="h-3 w-3 rounded-sm"
                      style={{
                        backgroundColor: getHeatmapCellColor(
                          {
                            profileAccent: option,
                            accentColor:
                              option === 'custom'
                                ? draft.accentColor || DEFAULT_ACCENT_COLOR
                                : '',
                          },
                          level,
                        ),
                      }}
                    />
                  ))}
                </span>,
              ),
            )}
          </div>

          {draft.profileAccent === 'custom' && (
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <label>
                <span className="mb-1 block text-xs">
                  Accent color
                </span>
                <input
                  type="color"
                  className="h-10 w-20 cursor-pointer surface"
                  value={draft.accentColor || DEFAULT_ACCENT_COLOR}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      accentColor: event.target.value,
                    }))
                  }
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {Object.entries(ACCENT_PRESET_COLORS)
                  .filter(([key]) => key !== 'default')
                  .map(([key, color]) => (
                    <button
                      key={key}
                      type="button"
                      className="h-8 w-8 rounded-full border border-base-300"
                      style={{ backgroundColor: color }}
                      title={PROFILE_ACCENT_LABELS[key as keyof typeof PROFILE_ACCENT_LABELS]}
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, accentColor: color }))
                      }
                    />
                  ))}
              </div>
            </div>
          )}

          {/* Everything below borrows the accent so the effect is obvious
              before saving. */}
          <div
            className="mt-4 rounded-lg border border-base-300 p-4"
            style={getProfileAccentStyle(draft)}
          >
            <p className="mb-2 text-xs uppercase tracking-wide text-base-content/70">
              Accent preview
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-primary btn-sm">
                Button
              </button>
              <span className="badge badge-primary">
                Badge
              </span>
              <progress
                className="progress progress-primary w-32"
                value={62}
                max={100}
              />
              <span
                className="text-sm font-semibold"
                style={{ color: resolveAccentColor(draft) }}
              >
                Popular Choice
              </span>
            </div>
          </div>
        </div>
      </CustomizationGroup>

      <CustomizationGroup>
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Banner effect
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {options.bannerEffects.map((option) =>
              optionButton(
                option,
                BANNER_EFFECT_LABELS[option],
                (draft.bannerEffect ?? 'none') === option,
                () =>
                  setDraft((prev) => ({ ...prev, bannerEffect: option })),
              ),
            )}
          </div>
        </div>
      </CustomizationGroup>

      <div className="flex justify-end">
        <button
          type="button"
          className="btn btn-primary"
          disabled={isPending}
          onClick={() => save(draft)}
        >
          {isPending ? (
            <>
              <Spinner size="sm" />
              Saving...
            </>
          ) : (
            'Save customization'
          )}
        </button>
      </div>
    </div>
  );
}

function CustomizationGroup({ children }: { children: React.ReactNode }) {
  return <div className="card surface">{children}</div>;
}
