import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Ellipsis, type LucideIcon } from 'lucide-react';
import { buttonClass, type ButtonSize } from './buttons';
import { moveInMenu } from '../../utils/menuKeys';

export interface MenuAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** Makes a switch of the action and shows its state. */
  checked?: boolean;
}

interface ActionMenuProps {
  /** Names the button for screen readers. */
  label: string;
  actions: MenuAction[];
  size?: ButtonSize;
  /** A button of its own in place of the three dots. */
  trigger?: { className: string; label?: string; content: ReactNode };
}

export const MENU_WIDTH = 224;
export const MENU_EDGE = 8;

export function MenuItems({ actions, onSelect }: { actions: MenuAction[]; onSelect: (action: MenuAction) => void }) {
  return actions.map((action) => {
    const Icon = action.icon;
    return (
      <li key={action.label} role="none" className={action.disabled ? 'menu-disabled' : undefined}>
        <button
          type="button"
          role={action.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
          aria-checked={action.checked}
          disabled={action.disabled}
          className={action.destructive ? 'gap-3 text-error' : 'gap-3'}
          onClick={() => onSelect(action)}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {action.label}
          {action.checked && <Check className="ml-auto h-4 w-4 shrink-0 text-success" aria-hidden="true" />}
        </button>
      </li>
    );
  });
}

/** The menu of a row or a page. */
function ActionMenu({ label, actions, size = 'sm', trigger }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const select = (action: MenuAction) => {
    close();
    action.onSelect();
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const trigger = triggerRef.current?.getBoundingClientRect();
      const height = menuRef.current?.offsetHeight ?? 0;
      if (!trigger) return;
      const below = trigger.bottom + 4;
      const fits = below + height <= window.innerHeight - MENU_EDGE;
      setPosition({
        top: fits ? below : Math.max(MENU_EDGE, trigger.top - height - 4),
        left: Math.max(MENU_EDGE, trigger.right - MENU_WIDTH),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  // The menu is hidden until it has its place, and a hidden element cannot take the focus.
  const isPlaced = position !== null;
  useEffect(() => {
    if (open && isPlaced) menuRef.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
  }, [open, isPlaced]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
    }
    moveInMenu(event, menuRef.current);
  };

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
      {open &&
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
            <MenuItems actions={actions} onSelect={select} />
          </ul>,
          triggerRef.current?.closest('dialog[open]') ?? document.body,
        )}
    </>
  );
}

export default ActionMenu;
