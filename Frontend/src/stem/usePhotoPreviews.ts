import { useEffect, useRef } from 'react';
import type { FormRow } from './logForm';

/**
 * Frees the previews of photos that left the form, and all of them when the form closes. The browser keeps
 * each photo in memory until then, and the window of the app can stay open for days.
 */
export function usePhotoPreviews(rows: FormRow[]) {
  const shown = useRef(new Set<string>());
  useEffect(() => {
    const now = new Set(rows.flatMap((row) => row.photos.map((photo) => photo.preview)));
    for (const preview of shown.current) if (!now.has(preview)) URL.revokeObjectURL(preview);
    shown.current = now;
  }, [rows]);
  useEffect(
    () => () => {
      shown.current.forEach((preview) => URL.revokeObjectURL(preview));
      shown.current = new Set();
    },
    [],
  );
}
