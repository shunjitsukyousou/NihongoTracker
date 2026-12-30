import type { KeyboardEvent } from 'react';

const MENU_ITEMS = 'button:enabled, a[href], input:enabled';

export const menuItems = (menu: Element | null) => [...(menu?.querySelectorAll<HTMLElement>(MENU_ITEMS) ?? [])];

/** The place that a key moves to, or null for another key. The place is -1 while no item has the focus. */
export function nextPlace(key: string, place: number, count: number): number | null {
  if (count === 0) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowDown') return (place + 1) % count;
  if (key === 'ArrowUp') return (place <= 0 ? count : place) - 1;
  return null;
}

/** The next item that starts with the typed text. The same letter again goes to the next item with it. */
export function findTyped(labels: string[], typed: string, place: number): number {
  const letters = [...typed.toLowerCase()];
  const isRepeat = letters.every((letter) => letter === letters[0]);
  const text = isRepeat ? letters[0] : letters.join('');
  const start = isRepeat ? place + 1 : Math.max(place, 0);
  for (let step = 0; step < labels.length; step++) {
    const index = (start + step) % labels.length;
    if (labels[index].trim().toLowerCase().startsWith(text)) return index;
  }
  return -1;
}

/** Moves the focus in an open menu with the arrows, Home, and End. Says if the key was one of them. */
export function moveInMenu(event: KeyboardEvent, menu: Element | null): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const items = menuItems(menu);
  const next = nextPlace(event.key, items.indexOf(document.activeElement as HTMLElement), items.length);
  if (next === null) return false;
  event.preventDefault();
  event.stopPropagation();
  items[next].focus();
  return true;
}

/**
 * The keys of a daisyUI `dropdown` that opens by its focus. Set it as `onKeyDown` of the element with this class.
 * The first child is the button, and `dropdown-content` is the menu.
 */
export function dropdownKeys(event: KeyboardEvent<HTMLElement>) {
  const dropdown = event.currentTarget;
  const button = dropdown.firstElementChild as HTMLElement;
  const menu = dropdown.querySelector('.dropdown-content');
  const reopen = () => dropdown.classList.remove('dropdown-close');

  if (event.key === 'Escape') {
    if (dropdown.classList.contains('dropdown-close')) return;
    // A dialog that an item opened covers the menu, but the item can keep the focus. The same press closes both.
    const isCovered = !dropdown.closest('dialog') && document.querySelector('dialog.modal-open') !== null;
    if (!isCovered) {
      event.preventDefault();
      event.stopPropagation();
    }
    button.focus();
    // The focus on the button keeps the menu open, so the class must close it.
    dropdown.classList.add('dropdown-close');
    dropdown.addEventListener('focusout', reopen, { once: true });
    dropdown.addEventListener('pointerdown', reopen, { once: true });
    return;
  }

  const isOnButton = event.target === button;
  const opens = event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown' || event.key === 'ArrowUp';
  if (!isOnButton) {
    moveInMenu(event, menu);
  } else if (opens && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    event.stopPropagation();
    reopen();
    const items = menuItems(menu);
    const chosen = items.find((item) => item.classList.contains('active'));
    (chosen ?? (event.key === 'ArrowUp' ? items[items.length - 1] : items[0]))?.focus();
  }
}
