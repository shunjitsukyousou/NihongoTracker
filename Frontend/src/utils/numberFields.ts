/**
 * Keeps the wheel from changing a number, for each number field of the app. A browser changes only the field
 * with the focus, so the field loses it. The page then scrolls as it does everywhere else.
 */
export function installNumberFields() {
  window.addEventListener(
    'wheel',
    (event) => {
      const field = event.target;
      if (field instanceof HTMLInputElement && field.type === 'number' && field === document.activeElement) field.blur();
    },
    { capture: true, passive: true },
  );
}
