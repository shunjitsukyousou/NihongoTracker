import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ellipsis, type LucideIcon } from 'lucide-react';
import { useNativeDismiss } from '../../native/useNativeDismiss';
import { isMobileApp } from '../../utils/nativeRuntime';
import Modal from './Modal';
import { buttonClass, type ButtonSize } from './buttons';

export interface MenuAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

interface ActionMenuProps {
  /** Names the button for screen readers, and the sheet of the phone. */
  label: string;
  /** The title of the sheet. Without it, the sheet shows the label. */
  title?: string;
  actions: MenuAction[];
  size?: ButtonSize;
  /** A button of its own in place of the three dots. */
  trigger?: { className: string; label?: string; content: ReactNode };
}

const MENU_WIDTH = 224;
const EDGE = 8;

/** The menu of a row or a page. The phone shows it as a sheet at the bottom. */
function ActionMenu({ label, title, actions, size = 'sm', trigger }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const sheet = isMobileApp();
  const floating = open && !sheet;
  useNativeDismiss(floating, () => setOpen(false));

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const select = (action: MenuAction) => {
    close();
    action.onSelect();
  };

  useLayoutEffect(() => {
    if (!floating) return undefined;
    const place = () => {
      const trigger = triggerRef.current?.getBoundingClientRect();
      const height = menuRef.current?.offsetHeight ?? 0;
      if (!trigger) return;
      const below = trigger.bottom + 4;
      const fits = below + height <= window.innerHeight - EDGE;
      setPosition({
        top: fits ? below : Math.max(EDGE, trigger.top - height - 4),
        left: Math.max(EDGE, trigger.right - MENU_WIDTH),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [floating]);

  useEffect(() => {
    if (!floating) return undefined;
    menuRef.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [floating]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? [])];
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = items.indexOf(document.activeElement as HTMLButtonElement) + step;
    items[(next + items.length) % items.length]?.focus();
  };

  const items = actions.map((action) => {
    const Icon = action.icon;
    return (
      <li key={action.label} role="none" className={action.disabled ? 'menu-disabled' : undefined}>
        <button
          type="button"
          role="menuitem"
          disabled={action.disabled}
          className={action.destructive ? 'gap-3 text-error' : 'gap-3'}
          onClick={() => select(action)}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {action.label}
        </button>
      </li>
    );
  });

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={
          trigger?.className ??
          buttonClass({ appearance: 'ghost', size, shape: 'square', className: 'shrink-0' })
        }
        aria-label={trigger ? trigger.label : label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger ? trigger.content : <Ellipsis className="h-4 w-4" />}
      </button>
      {sheet && open && (
        <Modal open onClose={() => setOpen(false)} title={title ?? label}>
          <ul role="menu" className="menu menu-lg w-full p-0">
            {items}
          </ul>
        </Modal>
      )}
      {floating &&
        createPortal(
          <ul
            ref={menuRef}
            role="menu"
            aria-label={label}
            className="menu surface-raised z-50 p-2"
            style={{
              position: 'fixed',
              width: MENU_WIDTH,
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              visibility: position ? 'visible' : 'hidden',
            }}
            onKeyDown={onKeyDown}
          >
            {items}
          </ul>,
          triggerRef.current?.closest('dialog[open]') ?? document.body,
        )}
    </>
  );
}

export default ActionMenu;
