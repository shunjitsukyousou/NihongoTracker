import { useProgramStatus } from '../hooks/useProgramStatus';
import { SEARCH_KEYS, type ListedKey, type PageKey } from '../utils/keys';
import { KeyCaps } from './ui/KeyCaps';
import Modal from './ui/Modal';

/** The keys of the menu in `App/src/main.rs`. */
const APP_KEYS: ListedKey[] = [
  { key: 'alt+arrowleft', name: 'Back' },
  { key: 'alt+arrowright', name: 'Forward' },
  { key: 'ctrl+r', name: 'Reload' },
  { key: 'ctrl+shift+i', name: 'Developer tools' },
];

/** The keys that work now. The caller reads them when it opens the list. */
export default function ShortcutList({ keys, onClose }: { keys: PageKey[] | null; onClose: () => void }) {
  const hasMenu = useProgramStatus() !== null;
  const groups = [
    { title: 'This page', keys: keys?.filter(({ everywhere }) => !everywhere) ?? [] },
    { title: 'Every page', keys: keys?.filter(({ everywhere }) => everywhere) ?? [] },
    { title: 'In the search', keys: SEARCH_KEYS },
    { title: 'App', keys: hasMenu ? APP_KEYS : [] },
  ].filter((group) => group.keys.length > 0);
  return (
    <Modal open={keys !== null} onClose={onClose} title="Keyboard shortcuts">
      <div className="space-y-5">
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h4 className="mb-1 text-sm font-semibold">{group.title}</h4>
            <dl className="divide-y divide-base-300/60">
              {group.keys.map(({ key, name }) => (
                <div key={key} className="flex items-center justify-between gap-4 py-1 text-sm">
                  <dt>{name}</dt>
                  <dd>
                    <KeyCaps of={key} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
