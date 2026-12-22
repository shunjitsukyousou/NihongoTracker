import Spinner from '../ui/Spinner';
import QueryError from '../ui/QueryError';
import DropdownSelect from '../ui/DropdownSelect';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { Info, Lock } from 'lucide-react';
import {
  getCustomizationFn,
  updateCustomizationFn,
} from '../../api/trackerApi';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { getAchievementName } from '../../utils/achievementText';
import {
  ACCENT_PRESET_COLORS,
  DEFAULT_FRAME_COLORS,
  FRAME_COLOR_DEFAULTS,
  getHeatmapCellColor,
  getNameEffectRender,
  getProfileAccentStyle,
  getSignatureStatText,
  resolveAccentColor,
} from '../../utils/customization';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import BannerEffectOverlay from '../BannerEffectOverlay';
import AvatarFrameDecoration from '../AvatarFrame';
import UserAvatar from '../UserAvatar';
import Field from '../ui/Field';
import { isMobileApp } from '../../utils/nativeRuntime';
import { useNativeUnsavedChanges } from '../../native/NativeDirtyContext';
import UnsavedChangesGuard from '../UnsavedChangesGuard';
import Button from '../ui/Button';
import type {
  AvatarFrame,
  BannerEffect,
  CustomizationLockReason,
  ProfileAccent,
  ICustomizationOption,
  IUserCustomization,
  NameEffect,
  SignatureStat,
} from '../../types';
import { displayNameOf } from '../../utils/displayName';

const NAME_EFFECT_LABELS = {
  none: 'None',
  gradient: 'Gradient',
  glow: 'Glow',
  shimmer: 'Shimmer',
  aura: 'Rainbow aura',
};

const AVATAR_FRAME_LABELS = {
  text: 'Text',
  none: 'None',
  gradient: 'Custom gradient',
  aura: 'Aura',
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  sakura: 'Sakura',
  neon: 'Neon',
  rainbow: 'Rainbow',
  hearts: 'Hearts',
  petals: 'Petals',
  starlight: 'Starlight',
  sigil: 'Crimson sigil',
  fireflies: 'Fireflies',
  constellations: 'Constellations',
  segmented: 'Segmented',
  sweep: 'Sweep',
  electric: 'Electroshock',
  crystal: 'Crystal',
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

const DEFAULT_COLOR_1 = '#7c3aed';
const DEFAULT_COLOR_2 = '#ec4899';
const DEFAULT_ACCENT_COLOR = '#7c3aed';

/**
 * Settings › Customization.
 *
 * The server is the source of truth for what is unlocked: this screen renders
 * whatever `GET /users/me/customization` reports, so adding a cosmetic (or
 * changing a tier rule) needs no change here.
 */
export default function CustomizationSettings() {
  const [nativeDirty, setNativeDirty] = useState(false);
  const clearNativeDirty = useNativeUnsavedChanges(nativeDirty);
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
        nameEffect: data.customization.nameEffect ?? 'none',
        nameColor1: data.customization.nameColor1 ?? '',
        nameColor2: data.customization.nameColor2 ?? '',
        namePulseIntensity: data.customization.namePulseIntensity ?? 60,
        namePulseSpeed: data.customization.namePulseSpeed ?? 3,
        avatarFrame: data.customization.avatarFrame ?? 'none',
        frameColor1: data.customization.frameColor1 ?? '',
        frameColor2: data.customization.frameColor2 ?? '',
        frameColor3: data.customization.frameColor3 ?? '',
        frameText: data.customization.frameText ?? '',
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
      clearNativeDirty();
      setNativeDirty(false);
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

  const previewEffect = getNameEffectRender(draft);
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

  function lockLabel(option: {
    lockReason: CustomizationLockReason;
    requirement?: number;
  }): string {
    switch (option.lockReason) {
      case 'level':
        return `Reach level ${option.requirement ?? 0}`;
      default:
        return '';
    }
  }

  function optionButton<T extends string>(
    option: ICustomizationOption<T>,
    label: string,
    selected: boolean,
    onSelect: () => void,
    preview?: React.ReactNode
  ) {
    const locked = !option.unlocked;
    return (
      <button
        key={option.value}
        type="button"
        disabled={locked}
        onClick={onSelect}
        title={locked ? lockLabel(option) : undefined}
        className={`btn h-auto min-h-16 flex-col gap-1 py-2 normal-case ${
          selected ? 'btn-primary' : 'btn-outline'
        }`}
      >
        {preview}
        <span className="flex items-center gap-1 text-xs font-medium">
          {locked && <Lock className="h-3 w-3" />}
          {label}
        </span>
        {locked && (
          <span className="text-[0.65rem] font-normal opacity-70">
            {lockLabel(option)}
          </span>
        )}
      </button>
    );
  }

  if (isMobileApp() && !isLoading && !options) return <div className="alert flex flex-col items-start" role="alert"><p>{navigator.onLine ? 'This screen could not be loaded.' : 'Offline. You can view data already saved by the app.'}</p><Button onClick={() => void refetch()}>Retry</Button></div>;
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
    <div className="native-customization space-y-6" onChangeCapture={() => setNativeDirty(true)} onClickCapture={(e) => { if ((e.target as HTMLElement).closest('button')) setNativeDirty(true); }}><UnsavedChangesGuard dirty={nativeDirty} />
      {prefersReducedMotion && (
        <div className="alert alert-info">
          <Info className="h-5 w-5 shrink-0" />
          <div>
            <h3 className="font-semibold">
              Animations are paused on your device
            </h3>
            <p className="text-sm">Your system has "reduce motion" turned on, so animated cosmetics (shimmer, name aura, animated frames, banner particles) are shown still instead of moving. Everyone else sees them animate.</p>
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
                    <span
                      className={`text-xl font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)] ${previewEffect.className}`}
                      style={previewEffect.style}
                    >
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

      <CustomizationGroup title="Name effect">
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Name effect
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {options.nameEffects.map((option) =>
              optionButton<NameEffect>(
                option,
                NAME_EFFECT_LABELS[option.value],
                (draft.nameEffect ?? 'none') === option.value,
                () =>
                  setDraft((prev) => ({ ...prev, nameEffect: option.value })),
              ),
            )}
          </div>

          {(draft.nameEffect ?? 'none') !== 'none' && (
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <label>
                <span className="mb-1 block text-xs">
                  Color 1
                </span>
                <input
                  type="color"
                  className="h-10 w-20 cursor-pointer surface disabled:cursor-not-allowed"
                  disabled={!options.customNameColors.unlocked}
                  value={draft.nameColor1 || DEFAULT_COLOR_1}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      nameColor1: event.target.value,
                    }))
                  }
                />
              </label>
              <label>
                <span className="mb-1 block text-xs">
                  Color 2
                </span>
                <input
                  type="color"
                  className="h-10 w-20 cursor-pointer surface disabled:cursor-not-allowed"
                  disabled={!options.customNameColors.unlocked}
                  value={draft.nameColor2 || DEFAULT_COLOR_2}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      nameColor2: event.target.value,
                    }))
                  }
                />
              </label>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    nameColor1: '',
                    nameColor2: '',
                  }))
                }
              >
                Use theme colors
              </button>
              {!options.customNameColors.unlocked && (
                <span className="flex items-center gap-1 text-xs text-warning">
                  <Lock className="h-3 w-3" />
                  {lockLabel(options.customNameColors)}
                </span>
              )}
            </div>
          )}
          {draft.nameEffect === 'aura' && (
            <div className="mt-4 grid max-w-xl gap-4 sm:grid-cols-2">
              <Field
                label="Pulse intensity"
                aside={`${draft.namePulseIntensity ?? 60}%`}
              >
                {(id) => (
                  <input
                    id={id}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    className="range range-primary range-sm"
                    value={draft.namePulseIntensity ?? 60}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        namePulseIntensity: event.target.valueAsNumber,
                      }))
                    }
                  />
                )}
              </Field>
              <Field
                label="Pulse speed"
                aside={`${(draft.namePulseSpeed ?? 3).toFixed(1)} s`}
              >
                {(id) => (
                  <input
                    id={id}
                    type="range"
                    min={0.5}
                    max={6}
                    step={0.5}
                    className="range range-primary range-sm"
                    value={draft.namePulseSpeed ?? 3}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        namePulseSpeed: event.target.valueAsNumber,
                      }))
                    }
                  />
                )}
              </Field>
            </div>
          )}
        </div>
      </CustomizationGroup>

      <CustomizationGroup title="Avatar frame">
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Avatar frame
          </h2>
          <p className="text-sm text-base-content/70">
            Metal frames are earned by leveling up. Animated ones come with a Patreon tier.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {options.avatarFrames.map((option) =>
              optionButton<AvatarFrame>(
                option,
                AVATAR_FRAME_LABELS[option.value],
                (draft.avatarFrame ?? 'none') === option.value,
                () =>
                  setDraft((prev) => ({ ...prev, avatarFrame: option.value })),
                <span className="flex h-16 w-16 items-center justify-center">
                  <AvatarFrameDecoration
                    frame={option.value}
                    customization={draft}
                    preview
                  >
                    <span className="block h-10 w-10 rounded-full bg-base-300" />
                  </AvatarFrameDecoration>
                </span>,
              ),
            )}
          </div>
          {FRAME_COLOR_DEFAULTS[draft.avatarFrame ?? 'none'] && (
            <div className="mt-4 flex flex-wrap items-end gap-4">
              {(draft.avatarFrame === 'sweep' || draft.avatarFrame === 'text' || draft.avatarFrame === 'constellations'
                ? (['frameColor1'] as const)
                : (['frameColor1', 'frameColor2', 'frameColor3'] as const)).map(
                (field, index) => (
                  <Field
                    key={field}
                    className="gap-0 p-0 [&>.fieldset-legend]:mb-1 [&>.fieldset-legend]:p-0 [&>.fieldset-legend]:font-normal"
                    label={draft.avatarFrame === 'constellations'
                      ? 'Star color'
                      : `Frame color ${index + 1}`}
                  >
                    {(id) => (
                      <input
                        id={id}
                        type="color"
                        className="h-10 w-20 cursor-pointer surface disabled:cursor-not-allowed"
                        value={
                          draft[field] ||
                          FRAME_COLOR_DEFAULTS[draft.avatarFrame ?? 'none']?.[index] ||
                          DEFAULT_FRAME_COLORS[index]
                        }
                        onChange={(event) =>
                          setDraft((prev) => ({
                            ...prev,
                            [field]: event.target.value,
                          }))
                        }
                      />
                    )}
                  </Field>
                ),
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm self-end"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    frameColor1: '',
                    frameColor2: '',
                    frameColor3: '',
                  }))
                }
              >
                Use theme colors
              </button>
            </div>
          )}
          {draft.avatarFrame === 'text' && (
            <Field
              className="mt-4 max-w-md"
              label="Circular text"
              hint="Up to 48 characters. Leave empty to use the default Japanese text."
            >
              {(id) => (
                <input
                  id={id}
                  type="text"
                  maxLength={48}
                  className="input w-full focus:input-primary"
                  value={draft.frameText || ''}
                  placeholder="日本語を楽しもう"
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      frameText: event.target.value,
                    }))
                  }
                />
              )}
            </Field>
          )}
        </div>
      </CustomizationGroup>

      <CustomizationGroup title="Equipped title">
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

      <CustomizationGroup title="Signature stat">
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Signature stat
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {options.signatureStats.map((option) =>
              optionButton<SignatureStat>(
                option,
                SIGNATURE_STAT_LABELS[option.value],
                (draft.signatureStat ?? 'none') === option.value,
                () =>
                  setDraft((prev) => ({
                    ...prev,
                    signatureStat: option.value,
                  })),
              ),
            )}
          </div>
        </div>
      </CustomizationGroup>

      <CustomizationGroup title="Profile accent">
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Profile accent
          </h2>
          <p className="text-sm text-base-content/70">
            Recolors your whole profile page for visitors: heatmap, progress bars, buttons and highlights.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {options.profileAccents.map((option) =>
              optionButton<ProfileAccent>(
                option,
                PROFILE_ACCENT_LABELS[option.value],
                (draft.profileAccent ?? 'default') === option.value,
                () =>
                  setDraft((prev) => ({
                    ...prev,
                    profileAccent: option.value,
                    // Picking "custom" with no color yet would be rejected by
                    // the API, so seed one the moment it is selected.
                    accentColor:
                      option.value === 'custom'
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
                            profileAccent: option.value,
                            accentColor:
                              option.value === 'custom'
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

      <CustomizationGroup title="Banner effect">
        <div className="card-body p-4 sm:p-6">
          <h2 className="card-title text-lg">
            Banner effect
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {options.bannerEffects.map((option) =>
              optionButton<BannerEffect>(
                option,
                BANNER_EFFECT_LABELS[option.value],
                (draft.bannerEffect ?? 'none') === option.value,
                () =>
                  setDraft((prev) => ({ ...prev, bannerEffect: option.value })),
              ),
            )}
          </div>
        </div>
      </CustomizationGroup>

      <div className="native-customization-save flex justify-end">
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

function CustomizationGroup({ title, children }: { title: string; children: React.ReactNode }) {
  if (!isMobileApp()) return <div className="card surface">{children}</div>;
  return <details className="collapse collapse-arrow surface" name="native-customization"><summary className="collapse-title font-semibold">{title}</summary><div className="collapse-content">{children}</div></details>;
}
