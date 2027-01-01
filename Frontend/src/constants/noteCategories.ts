/** A notebook belongs to a title, or to STEM with all its subjects. */
export type Notebook = { type: 'stem' } | { type: string; mediaId: string };

export interface NoteCategory {
  id: string;
  /** The name of one page. */
  label: string;
  /** The color of the square before a name. */
  dot: string;
  /** The color of a mention in a text. */
  mention: string;
}

const category = (id: string, label: string, dot: string, mention: string): NoteCategory => ({ id, label, dot, mention });

/** The categories of each title. `Server/src/note_pages.rs` has the same IDs. */
export const TITLE_CATEGORIES = [
  category('character', 'Character', 'bg-primary', 'bg-primary/25 decoration-primary hover:bg-primary/40'),
  category('place', 'Place', 'bg-info', 'bg-info/20 decoration-info hover:bg-info/35'),
  category('term', 'Term', 'bg-warning', 'bg-warning/20 decoration-warning hover:bg-warning/35'),
  category('event', 'Event', 'bg-error', 'bg-error/20 decoration-error hover:bg-error/35'),
  category('theory', 'Theory', 'bg-accent', 'bg-accent/20 decoration-accent hover:bg-accent/35'),
  category('note', 'Note', 'bg-base-content/50', 'bg-base-content/10 decoration-base-content/50 hover:bg-base-content/20'),
];

export const STEM_CATEGORIES = [
  category('theorem', 'Theorem', 'bg-primary', 'bg-primary/25 decoration-primary hover:bg-primary/40'),
  category('method', 'Method', 'bg-accent', 'bg-accent/20 decoration-accent hover:bg-accent/35'),
  category('mistake', 'Mistake', 'bg-error', 'bg-error/20 decoration-error hover:bg-error/35'),
  category('question', 'Question', 'bg-warning', 'bg-warning/20 decoration-warning hover:bg-warning/35'),
];

/** The topics come from the topic tree, so nobody makes a page of this category. */
export const TOPIC_CATEGORY = category('topic', 'Topic', 'bg-info', 'bg-info/20 decoration-info hover:bg-info/35');

const ALL = new Map([...TITLE_CATEGORIES, ...STEM_CATEGORIES, TOPIC_CATEGORY].map((item) => [item.id, item]));

export const categoriesOf = (notebook: { type: string }) => (notebook.type === 'stem' ? STEM_CATEGORIES : TITLE_CATEGORIES);

/** A page from a newer version can have a category that this one does not know. */
export const noteCategory = (id: string | undefined): NoteCategory => ALL.get(id ?? '') ?? TITLE_CATEGORIES[5];
