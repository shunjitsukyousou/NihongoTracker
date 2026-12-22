import Spinner from '../components/ui/Spinner';
import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  forwardRef,
  useImperativeHandle,
  useMemo,
} from 'react';
import Field from '../components/ui/Field';
import DropdownSelect from '../components/ui/DropdownSelect';
import NativeSettingsIndex from '../native/NativeSettingsIndex';
import { isMobileApp } from '../utils/nativeRuntime';
import { useNativeUnsavedChanges } from '../native/NativeDirtyContext';
import UnsavedChangesGuard from '../components/UnsavedChangesGuard';
import { useSearchParams } from 'react-router-dom';
import {
  clearUserDataFn,
  importLogFileFn,
  exportLogsCSVFn,
  updateUserFn,
  listApiKeysFn,
  generateApiKeyFn,
  deleteApiKeyFn,
  updateProfileLayoutFn,
  type IApiKey,
  type ICreatedApiKey,
} from '../api/trackerApi';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import {
  ILoginResponse,
  ProfileWidgetLayout,
} from '../types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useUserDataStore } from '../store/userData';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  PROFILE_WIDGETS,
  PROFILE_WIDGET_META,
  resolveProfileLayout,
} from '../utils/profileWidgets';
import ThemeSwitcher from '../components/ThemeSwitcher';
import TimezonePicker from '../components/TimezonePicker';
import TagManager from '../components/TagManager';
import CustomizationSettings from '../components/settings/CustomizationSettings';
import ImmersionLanguagesSettings from '../components/settings/ImmersionLanguagesSettings';
import PhoneAccessCard from '../components/settings/PhoneAccessCard';
import BackupSection from '../components/settings/BackupSection';
import SyncSection from '../components/settings/SyncSection';
import { PercentCrop } from 'react-image-crop';
import { canvasPreview } from '../utils/canvasPreview';
import ImageCropDialog, {
  ImageCropResult,
} from '../components/ImageCropDialog';
import { getUserTimezone } from '../utils/timezone';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { renderMarkdownWithSpoilers } from '../utils/markdown';
import MarkdownContent from '../components/ui/MarkdownContent';
import { MentionButton } from '../components/mentions/MentionPicker';
import MentionAutocomplete from '../components/mentions/MentionAutocomplete';
import {
  Bold,
  CloudDownload,
  CloudUpload,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  KeyRound,
  Link as LinkIcon,
  List,
  ListOrdered,
  Palette,
  Quote,
  Settings2,
  ShieldCheck,
  Tag,
  TriangleAlert,
  Type,
  UserRound,
  XCircle,
  EyeOff,
  HelpCircle,
  Download,
  Key,
  Copy,
  Check,
  Trash2,
  Plus,
  Eye,
  SplitSquareHorizontal,
  GripVertical,
  LayoutList,
  RotateCcw,
} from 'lucide-react';
import { DISPLAY_NAME_MAX_LENGTH, displayNameLength } from '../utils/displayName';
import { invalidateProgressQueries } from '../utils/logQueryInvalidation';

const ABOUT_MAX_LENGTH = 2000;
const DAY_START_HOURS = Array.from({ length: 13 }, (_, hour) => hour);

type GifCropMetadata = {
  x: number;
  y: number;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
};

const MAX_MEDIA_SIZE_MB = 8;

const AVATAR_DIMENSIONS = '230x230';
const BANNER_DIMENSIONS = '1700x330';

// The profile header paints the banner with `bg-cover` at a fixed height, so a
// crop that is taller than the header gets cut again on display. Crop at the
// header's own ratio instead: only the sides are trimmed on narrow screens.
const BANNER_ASPECT_RATIO = 1700 / 330;
const BANNER_ASPECT_CSS = '1700 / 330';

const toBytesFromMb = (mb: number): number => mb * 1024 * 1024;

const isGifMimeType = (mimeType?: string | null): boolean =>
  (mimeType ?? '').toLowerCase() === 'image/gif';

const isGifUploadFile = (file: File): boolean =>
  isGifMimeType(file.type) || file.name.toLowerCase().endsWith('.gif');

type AboutEditorProps = {
  aboutRef: React.MutableRefObject<string>;
  maxLength: number;
  onSelectionChange?: (
    selection: { start: number; end: number } | null,
  ) => void;
  initialValue?: string; // Used to trigger re-sync when user data changes
  onSave?: () => void;
  isSaving?: boolean;
  onPreviewChange?: (text: string) => void;
};

export type AboutEditorHandle = {
  insertSnippet: (prefix: string, suffix: string, placeholder: string) => void;
  getTextarea: () => HTMLTextAreaElement | null;
  needsLineBreak: () => boolean;
};

const AboutEditor = forwardRef<AboutEditorHandle, AboutEditorProps>(
  function AboutEditor(
    {
      aboutRef,
      maxLength,
      onSelectionChange,
      initialValue,
      onSave,
      isSaving,
      onPreviewChange,
    },
    ref,
  ) {
    const [length, setLength] = useState(aboutRef.current.length);
    const [value, setValue] = useState(aboutRef.current);
    const [isDirty, setIsDirty] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const lengthTimeoutRef = useRef<number | null>(null);

    // Sync when initialValue changes (e.g., on user data load)
    useEffect(() => {
      if (initialValue !== undefined && initialValue !== value) {
        setValue(initialValue);
        setLength(initialValue.length);
        aboutRef.current = initialValue;
        setIsDirty(false);
        onPreviewChange?.(initialValue);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialValue, aboutRef]);

    // Reset dirty state after save completes
    useEffect(() => {
      if (!isSaving && isDirty && initialValue === value) {
        setIsDirty(false);
      }
    }, [isSaving, isDirty, initialValue, value]);

    const needsLineBreak = useCallback(() => {
      const textarea = textareaRef.current;
      if (!textarea) return false;
      const selectionStart = textarea.selectionStart ?? value.length;
      if (selectionStart === 0) return false;
      return value[selectionStart - 1] !== '\n';
    }, [value]);

    const insertSnippet = useCallback(
      (prefix: string, suffix: string, placeholder: string) => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        const selectionStart = textarea.selectionStart ?? value.length;
        const selectionEnd = textarea.selectionEnd ?? value.length;
        const selectedText =
          selectionStart !== selectionEnd
            ? value.slice(selectionStart, selectionEnd)
            : placeholder;

        const newValue =
          value.slice(0, selectionStart) +
          prefix +
          selectedText +
          suffix +
          value.slice(selectionEnd);

        if (newValue.length > maxLength) {
          toast.error('About Me text is at the maximum length.');
          return;
        }

        setValue(newValue);
        aboutRef.current = newValue;
        setLength(newValue.length);
        onPreviewChange?.(newValue);

        // Set cursor position after React re-renders
        requestAnimationFrame(() => {
          textarea.focus();
          const startPos = selectionStart + prefix.length;
          const endPos = startPos + selectedText.length;
          textarea.setSelectionRange(startPos, endPos);
        });
      },
      [value, maxLength, aboutRef, onPreviewChange],
    );

    useImperativeHandle(
      ref,
      () => ({
        insertSnippet,
        getTextarea: () => textareaRef.current,
        needsLineBreak,
      }),
      [insertSnippet, needsLineBreak],
    );

    return (
      <>
        <textarea
          className="textarea focus:textarea-primary transition-colors w-full min-h-48 font-mono text-sm"
          placeholder="Tell people what you read, watch, or study (Markdown supported)"
          value={value}
          maxLength={maxLength}
          ref={textareaRef}
          onChange={(e) => {
            const newValue = e.target.value;
            setValue(newValue);
            aboutRef.current = newValue;
            setIsDirty(newValue !== (initialValue || ''));
            onPreviewChange?.(newValue);
            if (lengthTimeoutRef.current === null) {
              lengthTimeoutRef.current = window.setTimeout(() => {
                setLength(newValue.length);
                lengthTimeoutRef.current = null;
              }, 120);
            }
          }}
          onFocus={(e) => {
            const selection = {
              start: e.currentTarget.selectionStart,
              end: e.currentTarget.selectionEnd,
            };
            onSelectionChange?.(selection);
          }}
          onSelect={(e) => {
            const target = e.target as HTMLTextAreaElement;
            const selection = {
              start: target.selectionStart,
              end: target.selectionEnd,
            };
            onSelectionChange?.(selection);
          }}
        ></textarea>
        <MentionAutocomplete
          textareaRef={textareaRef}
          maxLength={maxLength}
          onChange={(newValue) => {
            setValue(newValue);
            aboutRef.current = newValue;
            setLength(newValue.length);
            setIsDirty(newValue !== (initialValue || ''));
            onPreviewChange?.(newValue);
          }}
        />
        <div className="flex justify-between items-center">
          <label className="label py-1"></label>
          <span className="text-base-content/70">
            {length}/{maxLength}
          </span>
        </div>
        {onSave && isDirty && (
          <div className="flex justify-end mt-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onSave}
              disabled={isSaving}
            >
              {isSaving ? (
                <Spinner size="sm" />
              ) : (
                'Save About'
              )}
            </button>
          </div>
        )}
      </>
    );
  },
);

type SettingsTab =
  | 'profile'
  | 'customization'
  | 'account'
  | 'preferences'
  | 'advanced';

const TAB_CONFIG = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'customization', label: 'Customization', icon: Palette },
  { id: 'account', label: 'Account', icon: ShieldCheck },
  { id: 'preferences', label: 'Preferences', icon: Settings2 },
  { id: 'advanced', label: 'Data Management', icon: CloudDownload },
] as const satisfies readonly {
  id: SettingsTab;
  label: string;
  icon: React.ElementType;
}[];

function SettingsScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user, setUser } = useUserDataStore();
  const detectedTimezone = getUserTimezone();
  const [activeTab, setActiveTab] = useState<SettingsTab>(() =>
    TAB_CONFIG.some(({ id }) => id === searchParams.get('tab'))
      ? searchParams.get('tab') as SettingsTab
      : 'profile',
  );
  const [nativeDirty, setNativeDirty] = useState(false);
  const [apiKeys, setApiKeys] = useState<IApiKey[]>([]);
  const [apiKeyName, setApiKeyName] = useState('');
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<ICreatedApiKey | null>(
    null,
  );
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [username, setUsername] = useState(user?.username || '');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const aboutRef = useRef(user?.about || '');
  const [aboutPreviewText, setAboutPreviewText] = useState(user?.about || '');
  const [aboutViewMode, setAboutViewMode] = useState<
    'edit' | 'preview' | 'split'
  >(isMobileApp() ? 'edit' : 'split');
  const [blurAdult, setBlurAdult] = useState(
    user?.settings?.blurAdultContent || false,
  );
  const [hideAdultFromSearch, setHideAdultFromSearch] = useState(
    user?.settings?.hideAdultFromSearch ?? false,
  );
  const [timezone, setTimezone] = useState(
    user?.settings?.timezone || detectedTimezone,
  );
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>(
    user?.settings?.weekStartsOn ?? 1,
  );
  const [dayStartHour, setDayStartHour] = useState(
    user?.settings?.dayStartHour ?? 0,
  );
  const [isInitialized, setIsInitialized] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState<string>('');
  const [bannerSrc, setBannerSrc] = useState<string>('');
  const [showAvatarCrop, setShowAvatarCrop] = useState(false);
  const [showBannerCrop, setShowBannerCrop] = useState(false);
  const [croppedAvatarFile, setCroppedAvatarFile] = useState<File | null>(null);
  const [croppedBannerFile, setCroppedBannerFile] = useState<File | null>(null);
  const [avatarCropMetadata, setAvatarCropMetadata] =
    useState<GifCropMetadata | null>(null);
  const [bannerCropMetadata, setBannerCropMetadata] =
    useState<GifCropMetadata | null>(null);
  const [avatarFileName, setAvatarFileName] = useState<string | null>(null);
  const [bannerFileName, setBannerFileName] = useState<string | null>(null);
  const [avatarMimeType, setAvatarMimeType] = useState<string | null>(null);
  const [bannerMimeType, setBannerMimeType] = useState<string | null>(null);
  const [avatarOriginalFileName, setAvatarOriginalFileName] = useState<
    string | null
  >(null);
  const [bannerOriginalFileName, setBannerOriginalFileName] = useState<
    string | null
  >(null);
  const [avatarMarkedForRemoval, setAvatarMarkedForRemoval] = useState(false);
  const [bannerMarkedForRemoval, setBannerMarkedForRemoval] = useState(false);
  const confirmUsernameRef = useRef<HTMLInputElement>(null);
  const [isUsernameMatch, setIsUsernameMatch] = useState(false);
  const avatarPreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const bannerPreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const aboutEditorRef = useRef<AboutEditorHandle>(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const imageUrlInputRef = useRef<HTMLInputElement>(null);

  const avatarMaxSizeMb = MAX_MEDIA_SIZE_MB;
  const bannerMaxSizeMb = MAX_MEDIA_SIZE_MB;
  const avatarMaxSizeBytes = toBytesFromMb(avatarMaxSizeMb);
  const bannerMaxSizeBytes = toBytesFromMb(bannerMaxSizeMb);

  useEffect(() => {
    if (isImageModalOpen) {
      requestAnimationFrame(() => {
        imageUrlInputRef.current?.focus();
      });
    }
  }, [isImageModalOpen]);

  const { mutate: updateUser, isPending } = useMutation({
    mutationFn: updateUserFn,
    onSuccess: (data: ILoginResponse) => {
      clearNativeDirty();
      setNativeDirty(false);
      toast.success('User updated');

      setUser(data);
      aboutRef.current = data.about || '';
      // AboutEditor will sync automatically via useEffect
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
      setCroppedAvatarFile(null);
      setAvatarCropMetadata(null);
      setAvatarFileName(null);
      setAvatarOriginalFileName(null);
      setAvatarMimeType(null);
      setAvatarMarkedForRemoval(false);
      if (avatarPreviewCanvasRef.current) {
        const canvas = avatarPreviewCanvasRef.current;
        const context = canvas.getContext('2d');
        if (context) {
          context.clearRect(0, 0, canvas.width, canvas.height);
        }
        canvas.classList.add('hidden');
      }
      if (bannerInputRef.current) {
        bannerInputRef.current.value = '';
      }
      setCroppedBannerFile(null);
      setBannerCropMetadata(null);
      setBannerFileName(null);
      setBannerOriginalFileName(null);
      setBannerMimeType(null);
      setBannerMarkedForRemoval(false);
      if (bannerPreviewCanvasRef.current) {
        const canvas = bannerPreviewCanvasRef.current;
        const context = canvas.getContext('2d');
        if (context) {
          context.clearRect(0, 0, canvas.width, canvas.height);
        }
        canvas.classList.add('hidden');
      }
      void queryClient.invalidateQueries({
        predicate: (query) => {
          return [
            'user',
            'notifications',
          ].includes(query.queryKey[0] as string);
        },
      });
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(getApiErrorMessage(error));
      } else {
        toast.error(error.message ? error.message : 'An error occurred');
      }
    },
  });

  // Mutation for saving just the about section
  const { mutate: saveAbout, isPending: isSavingAbout } = useMutation({
    mutationFn: updateUserFn,
    onSuccess: (data: ILoginResponse) => {
      toast.success('About updated');
      setUser(data);
      aboutRef.current = data.about || '';
      void queryClient.invalidateQueries({
        predicate: (query) => {
          return [
            'user',
            'notifications',
          ].includes(query.queryKey[0] as string);
        },
      });
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(getApiErrorMessage(error));
      } else {
        toast.error(error.message ? error.message : 'An error occurred');
      }
    },
  });

  const handleSaveAbout = useCallback(() => {
    const formData = new FormData();
    formData.append('about', aboutRef.current);
    saveAbout(formData);
  }, [saveAbout]);

  // Separate mutation for auto-saving preferences
  const { mutate: updatePreferences, isPending: isPreferencesPending } =
    useMutation({
      mutationFn: updateUserFn,
      onSuccess: (data: ILoginResponse) => {
        setUser(data);
        void queryClient.invalidateQueries({
          predicate: (query) => {
            return [
              'user',
              'notifications',
            ].includes(query.queryKey[0] as string);
          },
        });
      },
      onError: (error) => {
        toast.error(
          `${'Failed to save preference'}: ${getApiErrorMessage(error)}`,
        );
      },
    });

  // Debounced function to update preferences automatically
  const debouncedUpdatePreferences = useCallback(
    (prefType: string, value: string | boolean | number) => {
      const formData = new FormData();

      if (prefType === 'timezone') {
        formData.append('timezone', value as string);
      } else if (prefType === 'weekStartsOn') {
        formData.append('weekStartsOn', value.toString());
      } else if (prefType === 'dayStartHour') {
        formData.append('dayStartHour', value.toString());
      } else if (prefType === 'blurAdultContent') {
        formData.append('blurAdultContent', value.toString());
      } else if (prefType === 'hideAdultFromSearch') {
        formData.append('hideAdultFromSearch', value.toString());
      }

      updatePreferences(formData);
    },
    [updatePreferences],
  );

  // Use refs to track timeouts for debouncing
  const timezoneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const weekStartsOnTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dayStartHourTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurAdultTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const hideAdultFromSearchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  // Initialize state from user data once
  useEffect(() => {
    if (user && !isInitialized) {
      setUsername(user.username || '');
      setDisplayName(user.displayName || '');
      setBlurAdult(user.settings?.blurAdultContent || false);
      setHideAdultFromSearch(user.settings?.hideAdultFromSearch ?? false);
      setTimezone(user.settings?.timezone || detectedTimezone);
      setWeekStartsOn(user.settings?.weekStartsOn ?? 1);
      setDayStartHour(user.settings?.dayStartHour ?? 0);
      setIsInitialized(true);
    }
  }, [user, isInitialized, detectedTimezone]);

  useEffect(() => {
    if (
      isInitialized &&
      (user?.settings?.weekStartsOn ?? 1) !== weekStartsOn
    ) {
      if (weekStartsOnTimeoutRef.current) {
        clearTimeout(weekStartsOnTimeoutRef.current);
      }
      weekStartsOnTimeoutRef.current = setTimeout(() => {
        debouncedUpdatePreferences('weekStartsOn', weekStartsOn);
      }, 500);
    }

    return () => {
      if (weekStartsOnTimeoutRef.current) {
        clearTimeout(weekStartsOnTimeoutRef.current);
      }
    };
  }, [weekStartsOn, user?.settings?.weekStartsOn, debouncedUpdatePreferences, isInitialized]);

  useEffect(() => {
    if (
      isInitialized &&
      (user?.settings?.dayStartHour ?? 0) !== dayStartHour
    ) {
      if (dayStartHourTimeoutRef.current) {
        clearTimeout(dayStartHourTimeoutRef.current);
      }
      dayStartHourTimeoutRef.current = setTimeout(() => {
        debouncedUpdatePreferences('dayStartHour', dayStartHour);
      }, 500);
    }

    return () => {
      if (dayStartHourTimeoutRef.current) {
        clearTimeout(dayStartHourTimeoutRef.current);
      }
    };
  }, [dayStartHour, user?.settings?.dayStartHour, debouncedUpdatePreferences, isInitialized]);

  useEffect(() => {
    // Avoid wiping editor state when user is temporarily null (e.g. auth state transitions)
    if (user?.about !== undefined) {
      aboutRef.current = user.about;
    }
    // AboutEditor will sync automatically via useEffect watching aboutRef.current
  }, [user?.about]);

  // Auto-save preferences when they change (only after initialization)
  useEffect(() => {
    if (
      isInitialized &&
      user?.settings?.timezone !== timezone &&
      timezone !== (user?.settings?.timezone || detectedTimezone)
    ) {
      if (timezoneTimeoutRef.current) {
        clearTimeout(timezoneTimeoutRef.current);
      }
      timezoneTimeoutRef.current = setTimeout(() => {
        debouncedUpdatePreferences('timezone', timezone);
      }, 500);
    }

    return () => {
      if (timezoneTimeoutRef.current) {
        clearTimeout(timezoneTimeoutRef.current);
      }
    };
  }, [
    timezone,
    user?.settings?.timezone,
    debouncedUpdatePreferences,
    isInitialized,
    detectedTimezone,
  ]);

  useEffect(() => {
    if (isInitialized && user?.settings?.blurAdultContent !== blurAdult) {
      if (blurAdultTimeoutRef.current) {
        clearTimeout(blurAdultTimeoutRef.current);
      }
      blurAdultTimeoutRef.current = setTimeout(() => {
        debouncedUpdatePreferences('blurAdultContent', blurAdult);
      }, 500);
    }

    return () => {
      if (blurAdultTimeoutRef.current) {
        clearTimeout(blurAdultTimeoutRef.current);
      }
    };
  }, [
    blurAdult,
    user?.settings?.blurAdultContent,
    debouncedUpdatePreferences,
    isInitialized,
  ]);

  useEffect(() => {
    if (
      isInitialized &&
      user?.settings?.hideAdultFromSearch !== hideAdultFromSearch
    ) {
      if (hideAdultFromSearchTimeoutRef.current) {
        clearTimeout(hideAdultFromSearchTimeoutRef.current);
      }
      hideAdultFromSearchTimeoutRef.current = setTimeout(() => {
        debouncedUpdatePreferences('hideAdultFromSearch', hideAdultFromSearch);
      }, 500);
    }

    return () => {
      if (hideAdultFromSearchTimeoutRef.current) {
        clearTimeout(hideAdultFromSearchTimeoutRef.current);
      }
    };
  }, [
    hideAdultFromSearch,
    user?.settings?.hideAdultFromSearch,
    debouncedUpdatePreferences,
    isInitialized,
  ]);

  const { mutate: importFileLogs, isPending: isImportPending } = useMutation({
    mutationFn: importLogFileFn,
    onSuccess: (data) => {
      const logImportInput = document.getElementById(
        'logFileImport',
      ) as HTMLInputElement;
      if (logImportInput) {
        logImportInput.value = '';
      }
      toast.success(data.message);
      void queryClient.invalidateQueries({
        predicate: (query) => {
          return [
            'logs',
            'user',
            'ImmersionList',
            'userStats',
          ].includes(query.queryKey[0] as string);
        },
      });
      invalidateProgressQueries(queryClient);
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(getApiErrorMessage(error));
      } else {
        toast.error(error.message ? error.message : 'An error occurred');
      }
    },
  });

  const { mutate: exportLogs, isPending: isExportPending } = useMutation({
    mutationFn: exportLogsCSVFn,
    onSuccess: (data) => {
      const blob = new Blob([data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `nihongotracker-export-${user?.username || 'data'}-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Data exported successfully!');
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(error.response?.data.message || 'Failed to export data');
      } else {
        toast.error('Failed to export data');
      }
    },
  });

  const { mutate: clearData, isPending: isClearDataPending } = useMutation({
    mutationFn: clearUserDataFn,
    onSuccess: (data) => {
      toast.success(data.message);
      if (data.user) {
        setUser(data.user);
      }
      void queryClient.invalidateQueries();
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(getApiErrorMessage(error));
      } else {
        toast.error(error.message ? error.message : 'An error occurred');
      }
    },
  });

  const { mutate: fetchApiKeys, isPending: isLoadingApiKeys } = useMutation({
    mutationFn: listApiKeysFn,
    onSuccess: (data) => {
      setApiKeys(data);
    },
  });

  const { mutate: generateApiKey, isPending: isGeneratingKey } = useMutation({
    mutationFn: generateApiKeyFn,
    onSuccess: (data) => {
      setNewlyCreatedKey(data);
      setApiKeyName('');
      fetchApiKeys();
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(
          error.response?.data.message || 'Failed to create API key',
        );
      } else {
        toast.error('Failed to create API key');
      }
    },
  });

  const { mutate: deleteApiKey, isPending: isDeletingKey } = useMutation({
    mutationFn: deleteApiKeyFn,
    onSuccess: () => {
      toast.success('API key revoked');
      fetchApiKeys();
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(
          error.response?.data.message || 'Failed to revoke API key',
        );
      } else {
        toast.error('Failed to revoke API key');
      }
    },
  });

  // Fetch API keys on mount
  useEffect(() => {
    fetchApiKeys();

  }, [fetchApiKeys]);

  async function handleFileImport(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const logImportInput = document.getElementById(
      'logFileImport',
    ) as HTMLInputElement;
    if (!logImportInput.files || logImportInput.files.length === 0) {
      toast.error('Please select a file');
      return;
    }
    const file = logImportInput.files[0];
    const formData = new FormData();
    formData.append('logFileImport', file);
    importFileLogs(formData);
  }

  async function handleClearData() {
    if (!user) return;
    const inputValue = confirmUsernameRef.current?.value || '';
    if (inputValue !== user.username) {
      toast.error('Username does not match. Data was not deleted.');
      return;
    }
    (document.getElementById('clear_data_modal') as HTMLDialogElement).close();
    if (confirmUsernameRef.current) {
      confirmUsernameRef.current.value = '';
    }
    setIsUsernameMatch(false);
    clearData(inputValue);
  }

  const insertHeading = useCallback(
    (level: 1 | 2 | 3) => {
      const editor = aboutEditorRef.current;
      if (!editor) return;
      const hashes = '#'.repeat(level);
      const prefix = `${editor.needsLineBreak() ? '\n' : ''}${hashes} `;
      editor.insertSnippet(
        prefix,
        '',
        `Heading ${level}`,
      );
    },
    [],
  );

  const insertListItem = useCallback(
    (ordered: boolean) => {
      const editor = aboutEditorRef.current;
      if (!editor) return;
      const bullet = ordered ? '1. ' : '- ';
      const prefix = `${editor.needsLineBreak() ? '\n' : ''}${bullet}`;
      editor.insertSnippet(prefix, '', 'List item');
    },
    [],
  );

  const insertQuote = useCallback(() => {
    const editor = aboutEditorRef.current;
    if (!editor) return;
    const prefix = `${editor.needsLineBreak() ? '\n' : ''}> `;
    editor.insertSnippet(prefix, '', 'Quote text');
  }, []);

  const insertCodeBlock = useCallback(() => {
    const editor = aboutEditorRef.current;
    if (!editor) return;
    const lineBreak = editor.needsLineBreak() ? '\n' : '';
    const prefix = `${lineBreak}\`\`\`\n`;
    editor.insertSnippet(prefix, '\n```\n', 'code sample');
  }, []);

  const insertBold = useCallback(() => {
    aboutEditorRef.current?.insertSnippet(
      '**',
      '**',
      'bold text',
    );
  }, []);

  const insertItalic = useCallback(() => {
    aboutEditorRef.current?.insertSnippet(
      '*',
      '*',
      'italic text',
    );
  }, []);

  const insertInlineCode = useCallback(() => {
    aboutEditorRef.current?.insertSnippet(
      '`',
      '`',
      'code',
    );
  }, []);

  const insertLink = useCallback(() => {
    aboutEditorRef.current?.insertSnippet(
      '[',
      '](https://example.com)',
      'link text',
    );
  }, []);

  const insertSpoiler = useCallback(() => {
    aboutEditorRef.current?.insertSnippet(
      '||',
      '||',
      'spoiler text',
    );
  }, []);

  async function handleUpdateUser(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData();
    const trimmedUsername = username.trim();
    if (trimmedUsername && trimmedUsername !== (user?.username || '')) {
      formData.append('username', trimmedUsername);
    }
    updateUser(formData);
  }

  async function handleUpdateProfile(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData();

    if (displayName.trim() !== (user?.displayName ?? '')) {
      if (displayNameLength(displayName) > DISPLAY_NAME_MAX_LENGTH) {
        toast.error(`Display name must be ${DISPLAY_NAME_MAX_LENGTH} characters or less`);
        return;
      }
      formData.append('displayName', displayName.trim());
    }

    const storedAbout = user?.about ?? '';
    if (aboutRef.current !== storedAbout) {
      formData.append('about', aboutRef.current);
    }

    const selectedAvatarFile = avatarInputRef.current?.files?.[0];
    const selectedBannerFile = bannerInputRef.current?.files?.[0];

    const removingAvatar =
      avatarMarkedForRemoval && !croppedAvatarFile && !selectedAvatarFile;
    const removingBanner =
      bannerMarkedForRemoval && !croppedBannerFile && !selectedBannerFile;

    if (removingAvatar) {
      formData.append('removeAvatar', 'true');
    }

    if (removingBanner) {
      formData.append('removeBanner', 'true');
    }

    if (croppedAvatarFile) {
      formData.append('avatar', croppedAvatarFile);
    } else if (selectedAvatarFile) {
      formData.append('avatar', selectedAvatarFile);
    }

    if (
      selectedAvatarFile &&
      isGifMimeType(avatarMimeType) &&
      avatarCropMetadata
    ) {
      formData.append('avatarCrop', JSON.stringify(avatarCropMetadata));
    }

    if (croppedBannerFile) {
      formData.append('banner', croppedBannerFile);
    } else if (selectedBannerFile) {
      formData.append('banner', selectedBannerFile);
    }

    if (
      selectedBannerFile &&
      isGifMimeType(bannerMimeType) &&
      bannerCropMetadata
    ) {
      formData.append('bannerCrop', JSON.stringify(bannerCropMetadata));
    }

    updateUser(formData);
  }

  const getDefaultAvatarCrop = useCallback(
    (image: HTMLImageElement): PercentCrop => {
      const sizePx = Math.min(image.naturalWidth, image.naturalHeight) * 0.9;
      const widthPercent = (sizePx / image.naturalWidth) * 100;
      const heightPercent = (sizePx / image.naturalHeight) * 100;

      return {
        unit: '%',
        width: widthPercent,
        height: heightPercent,
        x: (100 - widthPercent) / 2,
        y: (100 - heightPercent) / 2,
      };
    },
    [],
  );

  const getInitialBannerCrop = useCallback(
    (image: HTMLImageElement): PercentCrop => {
      const { naturalWidth, naturalHeight } = image;
      const targetAspectRatio = BANNER_ASPECT_RATIO;
      const imageAspectRatio = naturalWidth / naturalHeight;

      let cropWidthPercent: number;
      let cropHeightPercent: number;

      if (imageAspectRatio > targetAspectRatio) {
        cropHeightPercent = 80;
        cropWidthPercent =
          (cropHeightPercent * targetAspectRatio * naturalHeight) /
          naturalWidth;

        if (cropWidthPercent > 95) {
          cropWidthPercent = 80;
          cropHeightPercent =
            (cropWidthPercent * naturalWidth) /
            (targetAspectRatio * naturalHeight);
        }
      } else {
        cropWidthPercent = 80;
        cropHeightPercent =
          (cropWidthPercent * naturalWidth) /
          (targetAspectRatio * naturalHeight);

        if (cropHeightPercent > 95) {
          cropHeightPercent = 80;
          cropWidthPercent =
            (cropHeightPercent * targetAspectRatio * naturalHeight) /
            naturalWidth;
        }
      }

      const cropX = (100 - cropWidthPercent) / 2;
      const cropY = (100 - cropHeightPercent) / 2;

      return {
        unit: '%',
        width: cropWidthPercent,
        height: cropHeightPercent,
        x: cropX,
        y: cropY,
      };
    },
    [],
  );

  const handleAvatarCropApply = useCallback(
    async ({ crop, image }: ImageCropResult) => {
      const selectedFile = avatarInputRef.current?.files?.[0];
      const isGifSelection =
        (selectedFile ? isGifUploadFile(selectedFile) : false) ||
        isGifMimeType(avatarMimeType);

      if (isGifSelection) {
        setAvatarCropMetadata({
          x: Math.round(crop.x),
          y: Math.round(crop.y),
          width: Math.round(crop.width),
          height: Math.round(crop.height),
          sourceWidth: image.naturalWidth,
          sourceHeight: image.naturalHeight,
        });
        setCroppedAvatarFile(null);
        if (avatarPreviewCanvasRef.current) {
          const canvas = avatarPreviewCanvasRef.current;
          const context = canvas.getContext('2d');
          if (context) {
            context.clearRect(0, 0, canvas.width, canvas.height);
          }
          canvas.classList.add('hidden');
        }
        return;
      }

      if (!avatarPreviewCanvasRef.current) {
        return;
      }

      setAvatarCropMetadata(null);
      await canvasPreview(image, avatarPreviewCanvasRef.current, crop);
      avatarPreviewCanvasRef.current.classList.remove('hidden');

      avatarPreviewCanvasRef.current.toBlob(
        (blob) => {
          if (blob) {
            const sourceName = avatarOriginalFileName || avatarFileName;
            const baseName = sourceName
              ? sourceName.replace(/\.[^/.]+$/, '')
              : 'avatar';
            const croppedFile = new File([blob], `${baseName}-cropped.jpg`, {
              type: 'image/jpeg',
            });
            setCroppedAvatarFile(croppedFile);
            setAvatarMimeType(croppedFile.type);
            setAvatarFileName(croppedFile.name);
            if (avatarInputRef.current) {
              const dataTransfer = new DataTransfer();
              dataTransfer.items.add(croppedFile);
              avatarInputRef.current.files = dataTransfer.files;
            }
          }
        },
        'image/jpeg',
        0.9,
      );
    },
    [avatarFileName, avatarMimeType, avatarOriginalFileName],
  );

  const handleBannerCropApply = useCallback(
    async ({ crop, image }: ImageCropResult) => {
      const selectedFile = bannerInputRef.current?.files?.[0];
      const isGifSelection =
        (selectedFile ? isGifUploadFile(selectedFile) : false) ||
        isGifMimeType(bannerMimeType);

      if (isGifSelection) {
        setBannerCropMetadata({
          x: Math.round(crop.x),
          y: Math.round(crop.y),
          width: Math.round(crop.width),
          height: Math.round(crop.height),
          sourceWidth: image.naturalWidth,
          sourceHeight: image.naturalHeight,
        });
        setCroppedBannerFile(null);
        if (bannerPreviewCanvasRef.current) {
          const canvas = bannerPreviewCanvasRef.current;
          const context = canvas.getContext('2d');
          if (context) {
            context.clearRect(0, 0, canvas.width, canvas.height);
          }
          canvas.classList.add('hidden');
        }
        return;
      }

      if (!bannerPreviewCanvasRef.current) {
        return;
      }

      setBannerCropMetadata(null);
      await canvasPreview(image, bannerPreviewCanvasRef.current, crop);
      bannerPreviewCanvasRef.current.classList.remove('hidden');

      bannerPreviewCanvasRef.current.toBlob(
        (blob) => {
          if (blob) {
            const sourceName = bannerOriginalFileName || bannerFileName;
            const baseName = sourceName
              ? sourceName.replace(/\.[^/.]+$/, '')
              : 'banner';
            const croppedFile = new File([blob], `${baseName}-cropped.jpg`, {
              type: 'image/jpeg',
            });
            setCroppedBannerFile(croppedFile);
            setBannerMimeType(croppedFile.type);
            setBannerFileName(croppedFile.name);
            if (bannerInputRef.current) {
              const dataTransfer = new DataTransfer();
              dataTransfer.items.add(croppedFile);
              bannerInputRef.current.files = dataTransfer.files;
            }
          }
        },
        'image/jpeg',
        0.9,
      );
    },
    [bannerFileName, bannerMimeType, bannerOriginalFileName],
  );

  const handleAvatarCropClose = useCallback(() => {
    setShowAvatarCrop(false);
    setAvatarSrc('');
  }, []);

  const handleAvatarCropCancel = useCallback(() => {
    setShowAvatarCrop(false);
    setAvatarSrc('');
    setAvatarFileName(null);
    setAvatarOriginalFileName(null);
    setCroppedAvatarFile(null);
    setAvatarCropMetadata(null);
    setAvatarMimeType(null);
    if (avatarInputRef.current) {
      avatarInputRef.current.value = '';
    }
  }, []);

  const handleBannerCropClose = useCallback(() => {
    setShowBannerCrop(false);
    setBannerSrc('');
  }, []);

  const handleBannerCropCancel = useCallback(() => {
    setShowBannerCrop(false);
    setBannerSrc('');
    setBannerFileName(null);
    setBannerOriginalFileName(null);
    setCroppedBannerFile(null);
    setBannerCropMetadata(null);
    setBannerMimeType(null);
    if (bannerInputRef.current) {
      bannerInputRef.current.value = '';
    }
  }, []);

  const handleRemoveAvatarClick = useCallback(() => {
    setAvatarMarkedForRemoval(true);
    setShowAvatarCrop(false);
    setAvatarSrc('');
    setAvatarFileName(null);
    setAvatarOriginalFileName(null);
    setCroppedAvatarFile(null);
    setAvatarCropMetadata(null);
    setAvatarMimeType(null);
    if (avatarInputRef.current) {
      avatarInputRef.current.value = '';
    }
    if (avatarPreviewCanvasRef.current) {
      const canvas = avatarPreviewCanvasRef.current;
      const context = canvas.getContext('2d');
      if (context) {
        context.clearRect(0, 0, canvas.width, canvas.height);
      }
      canvas.classList.add('hidden');
    }
  }, []);

  const handleRemoveBannerClick = useCallback(() => {
    setBannerMarkedForRemoval(true);
    setShowBannerCrop(false);
    setBannerSrc('');
    setBannerFileName(null);
    setBannerOriginalFileName(null);
    setCroppedBannerFile(null);
    setBannerCropMetadata(null);
    setBannerMimeType(null);
    if (bannerInputRef.current) {
      bannerInputRef.current.value = '';
    }
    if (bannerPreviewCanvasRef.current) {
      const canvas = bannerPreviewCanvasRef.current;
      const context = canvas.getContext('2d');
      if (context) {
        context.clearRect(0, 0, canvas.width, canvas.height);
      }
      canvas.classList.add('hidden');
    }
  }, []);

  function onSelectAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > avatarMaxSizeBytes) {
      toast.error(`Avatar must be smaller than ${avatarMaxSizeMb}MB`);
      e.target.value = '';
      return;
    }

    setAvatarMarkedForRemoval(false);
    setAvatarFileName(file.name);
    setAvatarOriginalFileName(file.name);
    setAvatarMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      setAvatarSrc(reader.result as string);
      setShowAvatarCrop(true);
    };
    reader.readAsDataURL(file);
  }

  function onSelectBannerFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > bannerMaxSizeBytes) {
      toast.error(`Banner must be smaller than ${bannerMaxSizeMb}MB`);
      e.target.value = '';
      return;
    }

    setBannerMarkedForRemoval(false);
    setBannerFileName(file.name);
    setBannerOriginalFileName(file.name);
    setBannerMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      setBannerSrc(reader.result as string);
      setShowBannerCrop(true);
    };
    reader.readAsDataURL(file);
  }

  const renderedAboutPreview = useMemo(() => {
    if (!aboutPreviewText.trim()) return '';
    return renderMarkdownWithSpoilers(aboutPreviewText);
  }, [aboutPreviewText]);

  // ::: Markdown toolbar :::
  const MarkdownToolbar = (
    <div className="flex flex-wrap gap-1 mb-2 p-2 bg-base-200 rounded-t-lg border border-base-300 border-b-0">
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={() => insertHeading(1)}
        title="Heading 1"
        aria-label="Insert heading level 1"
      >
        <Heading1 className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={() => insertHeading(2)}
        title="Heading 2"
        aria-label="Insert heading level 2"
      >
        <Heading2 className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={() => insertHeading(3)}
        title="Heading 3"
        aria-label="Insert heading level 3"
      >
        <Heading3 className="w-4 h-4" />
      </button>
      <div
        className="w-px bg-base-300/60 self-stretch"
        aria-hidden="true"
      ></div>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={insertBold}
        title="Bold"
        aria-label="Insert bold text"
      >
        <Bold className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={insertItalic}
        title="Italic"
        aria-label="Insert italic text"
      >
        <Italic className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={insertInlineCode}
        title="Inline code"
        aria-label="Insert inline code"
      >
        <Type className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={insertCodeBlock}
        title="Code block"
        aria-label="Insert code block"
      >
        <Code className="w-4 h-4" />
      </button>
      <div
        className="w-px bg-base-300/60 self-stretch"
        aria-hidden="true"
      ></div>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={() => insertListItem(false)}
        title="Bulleted list"
        aria-label="Insert bulleted list"
      >
        <List className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={() => insertListItem(true)}
        title="Numbered list"
        aria-label="Insert numbered list"
      >
        <ListOrdered className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={insertQuote}
        title="Quote"
        aria-label="Insert quote"
      >
        <Quote className="w-4 h-4" />
      </button>
      <div
        className="w-px bg-base-300/60 self-stretch"
        aria-hidden="true"
      ></div>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={insertLink}
        title="Link"
        aria-label="Insert link"
      >
        <LinkIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={insertSpoiler}
        title="Spoiler"
        aria-label="Insert spoiler"
      >
        <EyeOff className="w-4 h-4" />
      </button>
      <MentionButton
        className="btn btn-ghost btn-xs"
        onInsert={(token) =>
          aboutEditorRef.current?.insertSnippet(token, '', '')
        }
      />
      <button
        type="button"
        className="btn btn-ghost btn-xs"
        onClick={() => {
          setImageUrl('');
          setImageAlt('');
          setIsImageModalOpen(true);
        }}
        title="Image"
        aria-label="Insert image"
      >
        <ImageIcon className="w-4 h-4" />
      </button>

      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          className={`btn btn-xs ${aboutViewMode === 'edit' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setAboutViewMode('edit')}
          title="Edit only"
        >
          <Code className="w-3 h-3" />
        </button>
        <button
          type="button"
          className={`btn btn-xs ${aboutViewMode === 'split' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setAboutViewMode('split')}
          title="Split view"
        >
          <SplitSquareHorizontal className="w-3 h-3" />
        </button>
        <button
          type="button"
          className={`btn btn-xs ${aboutViewMode === 'preview' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setAboutViewMode('preview')}
          title="Preview only"
        >
          <Eye className="w-3 h-3" />
        </button>
      </div>
    </div>
  );

  /* A pending crop replaces the stored image, so neither a remove button nor
     the "current image" thumbnail applies while one is staged. */
  const avatarHasPendingCrop = Boolean(croppedAvatarFile || avatarCropMetadata);
  const bannerHasPendingCrop = Boolean(croppedBannerFile || bannerCropMetadata);
  /* Whether the join shows a remove/undo pair at all. Which of the two it is
     comes from `*MarkedForRemoval`. */
  const canToggleAvatarRemoval = Boolean(user?.avatar && !avatarHasPendingCrop);
  const canToggleBannerRemoval = Boolean(user?.banner && !bannerHasPendingCrop);
  /* The preview column stays mounted (the crop handler draws into its canvas
     before any state updates) but must leave the flex row when it has nothing
     to show — otherwise its `gap` shortens the avatar input next to it, which
     is why it did not line up with the full-width banner input. The banner
     preview needs no such wrapper — it is a block in a column, so its hidden
     canvas already takes no space. */
  const showAvatarPreview =
    avatarHasPendingCrop || (Boolean(user?.avatar) && !avatarMarkedForRemoval);
  const clearNativeDirty = useNativeUnsavedChanges(nativeDirty || avatarHasPendingCrop || bannerHasPendingCrop || avatarMarkedForRemoval || bannerMarkedForRemoval, activeTab !== 'customization');

  if (isMobileApp() && !TAB_CONFIG.some(({ id }) => id === searchParams.get('tab'))) return <NativeSettingsIndex />;
  return (
    <div className="min-h-screen bg-base-200 pt-20">
      <UnsavedChangesGuard
        dirty={
          activeTab !== 'customization' &&
          (nativeDirty ||
            avatarHasPendingCrop ||
            bannerHasPendingCrop ||
            avatarMarkedForRemoval ||
            bannerMarkedForRemoval)
        }
      />
      <dialog
        id="clear_data_modal"
        className="modal modal-bottom sm:modal-middle"
      >
        <div className="modal-box">
          <h3 className="font-bold text-lg text-error mb-2">
            Clear All Data
          </h3>
          <p className="text-base-content/70 mb-4">
            This will permanently delete all your logs and statistics. This action{' '}
            <span className="font-bold text-error">
              cannot be undone
            </span>
            .
          </p>
          <p className="text-base-content/70 mb-4">
            To confirm, type your username:{' '}
            <span className="font-bold">{user?.username}</span>
          </p>
          <input
            type="text"
            className="input w-full mb-4"
            placeholder="Enter your username"
            ref={confirmUsernameRef}
            onChange={(e) => {
              setIsUsernameMatch(e.target.value === user?.username);
            }}
          />
          <div className="modal-action">
            <form method="dialog">
              <button
                className="btn btn-ghost"
                onClick={() => {
                  if (confirmUsernameRef.current) {
                    confirmUsernameRef.current.value = '';
                  }
                  setIsUsernameMatch(false);
                }}
              >
                Cancel
              </button>
            </form>
            <button
              className="btn btn-error"
              onClick={handleClearData}
              disabled={!isUsernameMatch || isClearDataPending}
            >
              {isClearDataPending ? (
                <Spinner size="sm" />
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                  Clear All Data
                </>
              )}
            </button>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button
            onClick={() => {
              if (confirmUsernameRef.current) {
                confirmUsernameRef.current.value = '';
              }
              setIsUsernameMatch(false);
            }}
          >
            close
          </button>
        </form>
      </dialog>

      <ImageCropDialog
        title="Crop Avatar"
        imageSrc={avatarSrc}
        isOpen={showAvatarCrop}
        aspect={1}
        modalBoxClassName="max-w-2xl"
        circular
        onClose={handleAvatarCropClose}
        onCancel={handleAvatarCropCancel}
        onApply={handleAvatarCropApply}
        getInitialCrop={getDefaultAvatarCrop}
      />

      <ImageCropDialog
        title="Crop Banner"
        imageSrc={bannerSrc}
        isOpen={showBannerCrop}
        aspect={BANNER_ASPECT_RATIO}
        minWidth={170}
        minHeight={33}
        keepSelection
        ruleOfThirds
        onClose={handleBannerCropClose}
        onCancel={handleBannerCropCancel}
        onApply={handleBannerCropApply}
        getInitialCrop={getInitialBannerCrop}
      />

      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Page Header: same block every other screen uses. A full-bleed
            bg-base-100 band here was the only one in the app. */}
        <div className="native-web-only mb-8">
          <h1 className="text-3xl font-bold text-base-content mb-2">
            Settings
          </h1>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          <aside className="native-web-only lg:w-64 flex-shrink-0">
            <div className="card surface sticky top-[calc(var(--site-header-offset)+1.5rem)] follow-site-header">
              <div className="card-body p-2">
                <nav className="flex flex-row lg:flex-col gap-1">
                  {TAB_CONFIG.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      id={`settings-tab-${id}`}
                      className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-150 text-left w-full cursor-pointer
 ${
   activeTab === id
     ? 'bg-primary text-primary-content shadow-sm'
     : 'text-base-content/70 hover:bg-base-200 hover:text-base-content'
 }`}
                      aria-label={label}
                      aria-current={activeTab === id ? 'page' : undefined}
                      onClick={() => {
                        setActiveTab(id);
                        // Keep the tab in the URL so a reload or a shared link opens it.
                        setSearchParams(
                          (previous) => {
                            const next = new URLSearchParams(previous);
                            next.set('tab', id);
                            return next;
                          },
                          { replace: true },
                        );
                      }}
                    >
                      <Icon className="h-4 w-4 flex-shrink-0" />
                      <span className="hidden sm:block">{label}</span>
                    </button>
                  ))}
                </nav>
              </div>
            </div>
          </aside>

          <main className="flex-1 min-w-0 space-y-6" onInputCapture={() => { if (activeTab === 'profile' || activeTab === 'account') setNativeDirty(true); }} onChangeCapture={() => { if (activeTab === 'profile' || activeTab === 'account') setNativeDirty(true); }}>
            {activeTab === 'profile' && (
              <div className="space-y-6">
                <div className="card surface">
                  <div className="card-body">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="p-3 bg-primary/10 rounded-lg">
                        <UserRound className="h-6 w-6 text-primary" />
                      </div>
                      <div>
                        <h2 className="text-2xl font-bold">
                          Profile
                        </h2>
                      </div>
                    </div>

                    <form onSubmit={handleUpdateProfile} className="space-y-8">
                      <Field
                        label="Display name"
                        aside={`${displayNameLength(displayName)}/${DISPLAY_NAME_MAX_LENGTH}`}
                      >
                        <input
                          type="text"
                          className="input w-full focus:input-primary"
                          placeholder={user?.username}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                        />
                      </Field>

                      <Field
                        label="About Me"
                        aside="Markdown supported"
                      >
                        {MarkdownToolbar}

                        <div
                          className={`border border-base-300 rounded-b-lg overflow-hidden ${aboutViewMode === 'split' ? 'grid grid-cols-2 divide-x divide-base-300' : ''}`}
                        >
                          {(aboutViewMode === 'edit' ||
                            aboutViewMode === 'split') && (
                            <div
                              className={aboutViewMode === 'split' ? '' : ''}
                            >
                              <AboutEditor
                                ref={aboutEditorRef}
                                aboutRef={aboutRef}
                                maxLength={ABOUT_MAX_LENGTH}
                                initialValue={user?.about}
                                onSave={handleSaveAbout}
                                isSaving={isSavingAbout}
                                onPreviewChange={setAboutPreviewText}
                              />
                            </div>
                          )}

                          {(aboutViewMode === 'preview' ||
                            aboutViewMode === 'split') && (
                            <div className="p-4 min-h-48 bg-base-50">
                              {aboutViewMode === 'split' && (
                                <div className="text-xs text-base-content/70 font-medium uppercase tracking-wide mb-3 flex items-center gap-1">
                                  <Eye className="w-3 h-3" />
                                  Preview
                                </div>
                              )}
                              {renderedAboutPreview ? (
                                <MarkdownContent
                                  className="prose prose-sm max-w-none"
                                  html={renderedAboutPreview}
                                />
                              ) : (
                                <p className="text-base-content/70 text-sm italic">
                                  {aboutViewMode === 'preview'
                                    ? 'Nothing to preview yet. Start typing in the editor.'
                                    : 'Preview will appear here...'}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </Field>

                      <Field label="Avatar">
                        <div className="flex flex-col sm:flex-row gap-4 items-start">
                          <div className="flex-1 w-full">
                            <div className="join w-full">
                              <input
                                type="file"
                                id="avatar"
                                ref={avatarInputRef}
                                className="file-input file-input-primary join-item flex-1"
                                accept="image/*"
                                onChange={onSelectAvatarFile}
                              />
                              {canToggleAvatarRemoval &&
                                (avatarMarkedForRemoval ? (
                                  <button
                                    type="button"
                                    className="btn btn-outline join-item"
                                    onClick={() =>
                                      setAvatarMarkedForRemoval(false)
                                    }
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                    Undo
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-error btn-outline join-item"
                                    onClick={handleRemoveAvatarClick}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    Remove avatar
                                  </button>
                                ))}
                            </div>
                            <label className="label pt-1 flex flex-col items-start gap-1">
                              <span className="text-base-content/70 leading-relaxed">
                                {`Allowed Formats: JPEG, PNG, WebP, GIF. Max size: ${avatarMaxSizeMb} MB. Optimal dimensions: ${AVATAR_DIMENSIONS}`}
                              </span>
                              {avatarHasPendingCrop && (
                                <span className="text-success">
                                  Cropped avatar ready to upload
                                </span>
                              )}
                              {canToggleAvatarRemoval &&
                                avatarMarkedForRemoval && (
                                  <span className="text-warning">
                                    Avatar will be removed when you save
                                  </span>
                                )}
                            </label>
                          </div>
                          {/* Always mounted: handleAvatarCropApply draws into
                              this canvas, so gating it on an existing avatar
                              would silently drop the crop for users without
                              one. Hidden rather than unmounted when empty so it
                              stops adding a gap beside the input. */}
                          <div
                            className={`flex-col items-center gap-2 ${
                              showAvatarPreview ? 'flex' : 'hidden'
                            }`}
                          >
                            {user?.avatar &&
                              !croppedAvatarFile &&
                              !avatarMarkedForRemoval && (
                                <img
                                  src={user.avatar}
                                  alt="Current avatar"
                                  className="rounded-lg border-2 border-base-300 shadow-sm object-cover"
                                  style={{
                                    width: 120,
                                    height: 120,
                                  }}
                                />
                              )}
                            <canvas
                              ref={avatarPreviewCanvasRef}
                              className="rounded-lg border-2 border-base-300 hidden shadow-sm flex-shrink-0"
                              style={{
                                objectFit: 'contain',
                                width: 120,
                                height: 120,
                              }}
                            />
                            {avatarCropMetadata && !croppedAvatarFile && (
                              <span className="text-xs text-success text-center max-w-[120px]">
                                GIF crop will be applied when you save
                              </span>
                            )}
                          </div>
                        </div>
                      </Field>

                      <Field label="Banner">
                        <div className="flex flex-col gap-4">
                          <div className="w-full">
                            <div className="join w-full">
                              <input
                                type="file"
                                id="banner"
                                ref={bannerInputRef}
                                className="file-input file-input-primary join-item flex-1"
                                accept="image/*"
                                onChange={onSelectBannerFile}
                              />
                              {canToggleBannerRemoval &&
                                (bannerMarkedForRemoval ? (
                                  <button
                                    type="button"
                                    className="btn btn-outline join-item"
                                    onClick={() =>
                                      setBannerMarkedForRemoval(false)
                                    }
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                    Undo
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-error btn-outline join-item"
                                    onClick={handleRemoveBannerClick}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    Remove banner
                                  </button>
                                ))}
                            </div>
                            <label className="label pt-1 flex flex-col items-start gap-1">
                              <span className="text-base-content/70 leading-relaxed">
                                {`Allowed Formats: JPEG, PNG, WebP, GIF. Max size: ${bannerMaxSizeMb} MB. Optimal dimensions: ${BANNER_DIMENSIONS}`}
                              </span>
                              {bannerHasPendingCrop && (
                                <span className="text-success">
                                  Cropped banner ready to upload
                                </span>
                              )}
                              {canToggleBannerRemoval &&
                                bannerMarkedForRemoval && (
                                  <span className="text-warning">
                                    Banner will be removed when you save
                                  </span>
                                )}
                            </label>
                          </div>
                          {/* Always mounted: see the avatar canvas above. */}
                          {user?.banner &&
                            !croppedBannerFile &&
                            !bannerMarkedForRemoval && (
                              <img
                                src={user.banner}
                                alt="Current banner"
                                className="rounded-lg border-2 border-base-300 shadow-sm object-cover object-center w-full"
                                style={{
                                  aspectRatio: BANNER_ASPECT_CSS,
                                }}
                              />
                            )}
                          <canvas
                            ref={bannerPreviewCanvasRef}
                            className="rounded-lg border-2 border-base-300 hidden shadow-sm w-full"
                            style={{
                              objectFit: 'cover',
                              aspectRatio: BANNER_ASPECT_CSS,
                            }}
                          />
                          {bannerCropMetadata && !croppedBannerFile && (
                            <span className="text-xs text-success">
                              GIF crop will be applied when you save
                            </span>
                          )}
                        </div>
                      </Field>

                      <div className="card-actions justify-end pt-2">
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={isPending}
                        >
                          {isPending ? (
                            <>
                              <Spinner size="sm" />
                              Saving...
                            </>
                          ) : (
                            <>
                              <Check className="h-4 w-4" />
                              Save Profile
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>

                <ProfileLayoutEditor />
              </div>
            )}

            {activeTab === 'customization' && <CustomizationSettings />}

            {activeTab === 'account' && (
              <div className="space-y-6">
                <div className="card surface">
                  <div className="card-body">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="p-3 bg-secondary/10 rounded-lg">
                        <ShieldCheck className="h-6 w-6 text-secondary" />
                      </div>
                      <div>
                        <h2 className="text-2xl font-bold">
                          Account
                        </h2>
                        <p className="text-base-content/70">
                          Change the username in your profile links.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleUpdateUser} className="space-y-6">
                      <Field label="Username" className="w-full">
                        <input
                          type="text"
                          className="input focus:input-secondary transition-colors w-full"
                          placeholder={
                            user?.username || 'Enter your username'
                          }
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                        />
                        <label className="label">
                          <span className="text-base-content/70">
                            {`Current: ${user?.username || 'Not set'}`}
                          </span>
                        </label>
                      </Field>

                      <div className="card-actions justify-end pt-4">
                        <button
                          type="submit"
                          className="btn btn-secondary"
                          disabled={
                            isPending ||
                            username.trim() === (user?.username || '')
                          }
                        >
                          {isPending ? (
                            <>
                              <Spinner size="sm" />
                              Updating...
                            </>
                          ) : (
                            <>
                              <KeyRound className="h-4 w-4" />
                              Update Account
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>

                <div className="card bg-error/5 border border-error/20 shadow-sm">
                  <div className="card-body">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="p-3 bg-error/10 rounded-lg">
                        <TriangleAlert className="h-6 w-6 text-error" />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold text-error">
                          Danger Zone
                        </h2>
                        <p className="text-error/70 text-sm">
                          Irreversible actions
                        </p>
                      </div>
                    </div>

                    <div className="alert alert-error alert-soft mb-4">
                      <XCircle className="stroke-current shrink-0 h-6 w-6" />
                      <div>
                        <h3 className="font-bold">Warning!</h3>
                        <div className="text-xs">
                          This action cannot be undone and will permanently delete all your data.
                        </div>
                      </div>
                    </div>

                    <button
                      className="btn btn-error w-full"
                      onClick={() =>
                        (
                          document.getElementById(
                            'clear_data_modal',
                          ) as HTMLDialogElement
                        )?.showModal()
                      }
                    >
                      <Trash2 className="h-5 w-5" />
                      Clear All Data
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'preferences' && (
              <div className="space-y-6">
                <ImmersionLanguagesSettings />
                <div className="card surface">
                  <div className="card-body">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="p-3 bg-accent/10 rounded-lg">
                        <Settings2 className="h-6 w-6 text-accent" />
                      </div>
                      <div>
                        <h2 className="text-2xl font-bold">
                          Preferences
                        </h2>
                      </div>
                    </div>

                    <div className="space-y-6">
                      <fieldset className="fieldset w-full p-0">
                        <legend className="fieldset-legend font-medium">
                          Theme
                        </legend>
                        <ThemeSwitcher />
                      </fieldset>

                      <fieldset className="fieldset w-full p-0">
                        <legend className="fieldset-legend font-medium gap-2">
                          Week starts on
                          {isPreferencesPending && (
                            <Spinner size="sm" />
                          )}
                        </legend>
                        <DropdownSelect
                          className="w-full"
                          value={weekStartsOn}
                          onChange={(event) =>
                            setWeekStartsOn(Number(event.target.value) as 0 | 1)
                          }
                          disabled={isPending || isPreferencesPending}
                        >
                          <option value={1}>Monday</option>
                          <option value={0}>Sunday</option>
                        </DropdownSelect>
                      </fieldset>

                      <fieldset className="fieldset w-full p-0">
                        <legend className="fieldset-legend font-medium gap-2">
                          Next day starts at
                          {isPreferencesPending && (
                            <Spinner size="sm" />
                          )}
                        </legend>
                        <DropdownSelect
                          className="w-full"
                          value={dayStartHour}
                          onChange={(event) =>
                            setDayStartHour(Number(event.target.value))
                          }
                          disabled={isPending || isPreferencesPending}
                        >
                          {DAY_START_HOURS.map((hour) => (
                            <option key={hour} value={hour}>
                              {hour === 0
                                ? 'Midnight (default)'
                                : `${String(hour).padStart(2, '0')}:00`}
                            </option>
                          ))}
                        </DropdownSelect>
                        <p className="label text-base-content/70 text-wrap">
                          Activity before this hour counts toward the previous day for streaks and daily goals. Useful if you stay up late.
                        </p>
                      </fieldset>

                      <fieldset className="fieldset w-full p-0">
                        <legend className="fieldset-legend font-medium gap-2">
                          Timezone
                          {isPreferencesPending && (
                            <Spinner size="sm" />
                          )}
                        </legend>
                        <TimezonePicker
                          value={timezone}
                          onChange={setTimezone}
                          disabled={isPending || isPreferencesPending}
                        />
                      </fieldset>

                      <div>
                        <label className="flex w-full cursor-pointer items-center justify-between gap-4">
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-medium">
                              Blur Adult Content
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {isPreferencesPending && (
                              <Spinner size="sm" />
                            )}
                            <input
                              type="checkbox"
                              className="toggle toggle-accent"
                              checked={blurAdult}
                              onChange={(e) => setBlurAdult(e.target.checked)}
                              disabled={isPreferencesPending}
                            />
                          </div>
                        </label>
                      </div>

                      <div>
                        <label className="flex w-full cursor-pointer items-center justify-between gap-4">
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-medium">
                              Hide adult media from search results
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {isPreferencesPending && (
                              <Spinner size="sm" />
                            )}
                            <input
                              type="checkbox"
                              className="toggle toggle-accent"
                              checked={hideAdultFromSearch}
                              onChange={(e) =>
                                setHideAdultFromSearch(e.target.checked)
                              }
                              disabled={isPreferencesPending}
                            />
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="card surface">
                  <div className="card-body">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="p-3 bg-accent/10 rounded-lg">
                        <Tag className="h-6 w-6 text-accent" />
                      </div>
                      <div>
                        <h2 className="text-2xl font-bold">
                          Tags
                        </h2>
                      </div>
                    </div>
                    <TagManager />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'advanced' && (
              <div className="space-y-6">
                <PhoneAccessCard />
                <div className="card surface">
                  <div className="card-body">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="p-3 bg-info/10 rounded-lg">
                        <CloudDownload className="h-6 w-6 text-info" />
                      </div>
                      <div>
                        <h2 className="text-2xl font-bold">
                          Data Management
                        </h2>
                      </div>
                    </div>

                    <div className="space-y-8">
                      <div>
                        <h3 className="font-semibold mb-3 text-base-content flex items-center gap-2">
                          <CloudUpload className="h-4 w-4 text-info" />
                          Import from File
                        </h3>
                        <form onSubmit={handleFileImport} className="space-y-3">
                          <input
                            type="file"
                            id="logFileImport"
                            className="file-input file-input-info w-full"
                            accept=".csv"
                          />
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm gap-1 text-info self-start"
                            onClick={() =>
                              (
                                document.getElementById(
                                  'other_csv_help_modal',
                                ) as HTMLDialogElement
                              ).showModal()
                            }
                          >
                            <HelpCircle className="w-4 h-4" />
                            CSV Format Help
                          </button>
                          <button
                            type="submit"
                            className="btn btn-info w-full"
                            disabled={isImportPending}
                          >
                            {isImportPending ? (
                              <>
                                <Spinner size="sm" />
                                Importing...
                              </>
                            ) : (
                              <>
                                <CloudUpload className="h-5 w-5" />
                                Import File
                              </>
                            )}
                          </button>
                        </form>
                      </div>

                      <div className="divider"></div>

                      <div>
                        <h3 className="font-semibold mb-1 text-base-content flex items-center gap-2">
                          <Download className="h-4 w-4 text-success" />
                          Export Data
                        </h3>
                        <button
                          type="button"
                          className="btn btn-success btn-outline w-full"
                          disabled={isExportPending}
                          onClick={() => exportLogs()}
                        >
                          {isExportPending ? (
                            <>
                              <Spinner size="sm" />
                              Exporting...
                            </>
                          ) : (
                            <>
                              <Download className="h-5 w-5" />
                              Export as CSV
                            </>
                          )}
                        </button>
                      </div>

                      <div className="divider"></div>

                      <BackupSection />

                      <div className="divider"></div>

                      <SyncSection />

                      <div>
                        <h3 className="font-semibold mb-1 text-base-content flex items-center gap-2">
                          <Key className="h-4 w-4" />
                          API Keys
                        </h3>
                        <p className="text-base-content/70 text-sm mb-3">
                          Generate API keys to interact with the NihongoTracker API programmatically. Use the{' '}
                          <a
                            href="/api/docs"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="link link-primary"
                          >
                            API documentation
                          </a>{' '}
                          to explore available endpoints.
                        </p>

                        <div className="flex gap-2 mb-4">
                          <input
                            type="text"
                            className="input focus:input-primary transition-colors flex-1"
                            placeholder="Key name (e.g. My Script)"
                            value={apiKeyName}
                            maxLength={100}
                            onChange={(e) => setApiKeyName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && apiKeyName.trim()) {
                                generateApiKey({ name: apiKeyName.trim() });
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={!apiKeyName.trim() || isGeneratingKey}
                            onClick={() =>
                              generateApiKey({ name: apiKeyName.trim() })
                            }
                          >
                            {isGeneratingKey ? (
                              <Spinner size="sm" />
                            ) : (
                              <Plus className="h-4 w-4" />
                            )}
                            Generate
                          </button>
                        </div>

                        {newlyCreatedKey && (
                          <div className="alert alert-success mb-4 max-w-full overflow-hidden">
                            <div className="w-full min-w-0 space-y-2">
                              <p className="font-semibold text-sm leading-snug">
                                Key created, copy it now, it won&apos;t be shown
                                again!
                              </p>

                              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 min-w-0">
                                <div className="min-w-0">
                                  <code className="block w-full text-xs bg-success-content/10 rounded px-2 py-2 overflow-x-auto whitespace-nowrap select-all">
                                    {newlyCreatedKey.key}
                                  </code>
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm shrink-0"
                                  onClick={() => {
                                    void navigator.clipboard.writeText(
                                      newlyCreatedKey.key,
                                    );
                                    setCopiedKeyId('new');
                                    setTimeout(
                                      () => setCopiedKeyId(null),
                                      2000,
                                    );
                                  }}
                                >
                                  {copiedKeyId === 'new' ? (
                                    <Check className="h-4 w-4 text-success" />
                                  ) : (
                                    <Copy className="h-4 w-4" />
                                  )}
                                </button>
                              </div>

                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  onClick={() => setNewlyCreatedKey(null)}
                                >
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {isLoadingApiKeys ? (
                          <div className="flex justify-center py-4">
                            <Spinner size="md" />
                          </div>
                        ) : apiKeys.length === 0 ? (
                          <p className="text-base-content/70 text-sm text-center py-4">
                            No API keys yet.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {apiKeys.map((key) => (
                              <div
                                key={key._id}
                                className="flex items-center gap-3 p-3 surface-muted"
                              >
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-sm truncate">
                                    {key.name}
                                  </p>
                                  <p className="text-xs text-base-content/70 font-mono">
                                    {key.keyPrefix}••••••••
                                  </p>
                                  <p className="text-xs text-base-content/70 mt-0.5">
                                    Created{' '}
                                    {new Date(
                                      key.createdAt,
                                    ).toLocaleDateString()}
                                    {key.lastUsedAt && (
                                      <>
                                        {' '}
                                        · Last used{' '}
                                        {new Date(
                                          key.lastUsedAt,
                                        ).toLocaleDateString()}
                                      </>
                                    )}
                                    {key.expiresAt && (
                                      <>
                                        {' '}
                                        · Expires{' '}
                                        {new Date(
                                          key.expiresAt,
                                        ).toLocaleDateString()}
                                      </>
                                    )}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm text-error hover:bg-error/10"
                                  disabled={isDeletingKey}
                                  onClick={async () => {
                                    const confirmed = await confirmDialog(
                                      `Revoke the key "${key.name}"? Apps that use it stop working at once.`,
                                      {
                                        destructive: true,
                                        confirmLabel: 'Revoke key',
                                      },
                                    );
                                    if (confirmed) deleteApiKey(key._id);
                                  }}
                                  title="Revoke key"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                    </div>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      <dialog
        id="insert-image-modal"
        className={`modal modal-bottom sm:modal-middle ${isImageModalOpen ? 'modal-open' : ''}`}
        onClose={() => setIsImageModalOpen(false)}
      >
        <div className="modal-box space-y-4">
          <h3 className="font-bold text-lg">
            Insert Image
          </h3>
          <fieldset className="fieldset">
            <legend className="fieldset-legend">
              Image URL
            </legend>
            <input
              type="url"
              className="input"
              placeholder="https://example.com/image.png"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              ref={imageUrlInputRef}
            />
          </fieldset>
          <fieldset className="fieldset">
            <legend className="fieldset-legend">Alt text</legend>
            <input
              type="text"
              className="input"
              placeholder="Describe the image"
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
            />
          </fieldset>
          <div className="modal-action">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setIsImageModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (!imageUrl.trim()) {
                  toast.error('Please provide an image URL');
                  return;
                }
                const url = imageUrl.trim();
                const alt = imageAlt.trim() || 'Image';
                aboutEditorRef.current?.insertSnippet('![', `](${url})`, alt);
                setIsImageModalOpen(false);
              }}
            >
              Insert
            </button>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop cursor-default">
          <button className="cursor-default">close</button>
        </form>
      </dialog>

      <dialog
        id="other_csv_help_modal"
        className="modal modal-bottom sm:modal-middle"
      >
        <div className="modal-box">
          <h3 className="text-lg font-bold mb-4">Custom CSV Format</h3>
          <p className="text-base-content/70 mb-4">Your CSV file should have the following columns as headers in the first row:</p>
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Required</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">date</code>
                  </td>
                  <td>
                    <span className="text-error font-semibold">
                      Yes
                    </span>
                  </td>
                  <td>
                    Date of the log (e.g.{' '}
                    <code className="text-xs">2025-01-15</code>)
                  </td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">type</code>
                  </td>
                  <td>
                    <span className="text-error font-semibold">
                      Yes
                    </span>
                  </td>
                  <td>
                    Log type:{' '}
                    <code className="text-xs">
                      reading, anime, vn, video, manga, audio, movie, other, tv
                      show
                    </code>
                  </td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">
                      mediaId
                    </code>
                  </td>
                  <td>No</td>
                  <td>AniList, VNDB or content ID for the media</td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">time</code>
                  </td>
                  <td>No</td>
                  <td>Time spent in minutes</td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">
                      characters
                    </code>
                  </td>
                  <td>No</td>
                  <td>Number of characters read</td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">
                      episodes
                    </code>
                  </td>
                  <td>No</td>
                  <td>Number of episodes watched</td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">pages</code>
                  </td>
                  <td>No</td>
                  <td>Number of pages read</td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">
                      description
                    </code>
                  </td>
                  <td>No</td>
                  <td>Description or title of the media</td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">tags</code>
                  </td>
                  <td>No</td>
                  <td>
                    Tag names separated by semicolons (e.g.{' '}
                      <code className="text-xs">tag1;tag2</code>)
                  </td>
                </tr>
                <tr>
                  <td>
                    <code className="badge badge-neutral badge-sm">
                      language
                    </code>
                  </td>
                  <td>No</td>
                  <td>
                    Language code, such as <code className="text-xs">ja</code> or{' '}
                      <code className="text-xs">zh</code>. Without it, the log gets the
                      language of the last log of its title, or your first language.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-4 p-3 surface-muted">
            <p className="text-sm font-semibold mb-1">Example:</p>
            <code className="text-xs block whitespace-pre-wrap text-base-content/80">
              {`date,type,mediaId,time,characters,episodes,pages,description,tags\n2025-01-15,reading,,60,5000,,,My Novel,novels;fiction\n2025-01-16,anime,21,24,,2,,Anime Title,`}
            </code>
          </div>
          <div className="modal-action">
            <form method="dialog">
              <button className="btn btn-primary">Got it!</button>
            </form>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button>close</button>
        </form>
      </dialog>

    </div>
  );
}

// ─── Profile Layout Editor ───────────────────────────────────────────────────
// Reorder + show/hide the widgets in the left column of your profile page.

type SortableWidgetRowProps = {
  id: string;
  label: string;
  description?: string;
  visible: boolean;
  ownerOnly?: boolean;
  onToggle: () => void;
};

function SortableWidgetRow({
  id,
  label,
  description,
  visible,
  ownerOnly,
  onToggle,
}: SortableWidgetRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 rounded-lg border border-base-300 bg-base-100 p-3 ${
        !visible ? 'opacity-60' : ''
      }`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-base-content/70 hover:text-base-content/70 active:cursor-grabbing"
        aria-label="Drag to reorder"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{label}</span>
          {ownerOnly && (
            <span className="badge badge-ghost badge-xs shrink-0">
              Only you
            </span>
          )}
        </div>
        {description && (
          <p className="truncate text-xs text-base-content/70">{description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onToggle}
        className="btn btn-ghost btn-sm btn-square"
        title={visible ? 'Hide widget' : 'Show widget'}
        aria-label={
          visible ? 'Hide widget' : 'Show widget'
        }
      >
        {visible ? (
          <Eye className="h-4 w-4" />
        ) : (
          <EyeOff className="h-4 w-4 text-base-content/70" />
        )}
      </button>
    </div>
  );
}

function ProfileLayoutEditor() {
  const { user, setUser } = useUserDataStore();
  const queryClient = useQueryClient();
  const [layout, setLayout] = useState<ProfileWidgetLayout[]>(() =>
    resolveProfileLayout(user?.settings?.profileLayout),
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const { mutate: save, isPending } = useMutation({
    mutationFn: updateProfileLayoutFn,
    onSuccess: (data) => {
      if (user) {
        setUser({
          ...user,
          settings: {
            ...user.settings,
            profileLayout: data.profileLayout,
          },
        } as ILoginResponse);
      }
      void queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] === 'user',
      });
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(
          `Failed to save layout: ${error.response?.data?.message ?? ''}`,
        );
      } else {
        toast.error('Failed to save profile layout');
      }
    },
  });

  const persist = (next: ProfileWidgetLayout[]) => {
    setLayout(next);
    save(next);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = layout.findIndex((w) => w.id === active.id);
    const newIndex = layout.findIndex((w) => w.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    persist(arrayMove(layout, oldIndex, newIndex));
  };

  const toggleVisibility = (id: string) => {
    persist(
      layout.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)),
    );
  };

  const resetDefault = () => {
    persist(PROFILE_WIDGETS.map((w) => ({ id: w.id, visible: true })));
  };

  return (
    <div className="card surface">
      <div className="card-body">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-3">
              <LayoutList className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">Profile Layout</h2>
              <p className="text-base-content/70">Drag to reorder the widgets on your profile, or hide the ones you don't want to show.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetDefault}
            className="btn btn-ghost btn-sm gap-1"
            disabled={isPending}
            title="Reset to default order"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={layout.map((w) => w.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="flex flex-col gap-2">
              {layout.map((w) => {
                const meta = PROFILE_WIDGET_META[w.id];
                if (!meta) return null;
                return (
                  <SortableWidgetRow
                    key={w.id}
                    id={w.id}
                    label={meta.label}
                    description={
                      meta.description
                    }
                    visible={w.visible}
                    ownerOnly={meta.ownerOnly}
                    onToggle={() => toggleVisibility(w.id)}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>

        <p className="mt-3 text-xs text-base-content/70">
          Changes save automatically and apply to how everyone sees your profile.
        </p>
      </div>
    </div>
  );
}

export default SettingsScreen;
