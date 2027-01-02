import { AppWindow } from 'lucide-react';
import { CUSTOM_PROGRAM } from '../../api/programsApi';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { whereText, type LibraryItem } from '../../utils/library';

/** The texts of an entry for its card and its row. */
export function useEntryTexts(entry: LibraryItem) {
  const { formatRelativeDate } = useDateFormatting();
  const coverType = entry.type === CUSTOM_PROGRAM ? (entry.logType ?? 'other') : entry.type;
  const type = entry.type === CUSTOM_PROGRAM
    ? { label: 'Custom name', icon: AppWindow, color: 'text-base-content/70' }
    : mediaTypeConfig(entry.type);
  const launchedAt = entry.program?.launchedAt;
  return { coverType, type, where: whereText(entry), launched: launchedAt ? `Launched ${formatRelativeDate(launchedAt)}` : null };
}
