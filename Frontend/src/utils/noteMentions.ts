/** What a note can mention: a page of the notebook or a topic of STEM. */
export type NoteTargetKind = 'note' | 'topic';

export interface NoteTarget {
  kind: NoteTargetKind;
  id: string;
}

export interface NoteMentionPart extends NoteTarget {
  label: string;
}

/** The code of a mention in a text, such as `[[note:6b37b8|凪]]`. `note_pages.rs` reads the same form. */
const SOURCE = String.raw`\[\[(note|topic):([^\]|\s]+)(?:\|([^\]\n]{0,200}))?\]\]`;

export function readNoteMention(text: string): (NoteMentionPart & { raw: string }) | null {
  const match = new RegExp(`^${SOURCE}`).exec(text);
  return match && { raw: match[0], kind: match[1] as NoteTargetKind, id: match[2], label: match[3]?.trim() || match[2] };
}

export function buildNoteMention({ kind, id }: NoteTarget, name: string): string {
  const label = name.replace(/[[\]|\n\r]+/g, ' ').trim().slice(0, 200);
  return `[[${kind}:${id}${label ? `|${label}` : ''}]]`;
}

/** The texts and the mentions of a note, in their order. */
export function splitMentions(text: string): (string | NoteMentionPart)[] {
  const parts: (string | NoteMentionPart)[] = [];
  let at = 0;
  for (const match of text.matchAll(new RegExp(SOURCE, 'g'))) {
    if (match.index > at) parts.push(text.slice(at, match.index));
    parts.push({ kind: match[1] as NoteTargetKind, id: match[2], label: match[3]?.trim() || match[2] });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}

/** A text with the words of its mentions, also of titles, for a place that shows no mentions. */
export const plainMentions = (text: string) =>
  text.replace(/\[\[[a-z -]+:([^\]|\s]+)(?:\|([^\]\n]*))?\]\]/g, (_, id: string, label?: string) => label?.trim() || id);

/** The page of a mention in the app. */
export const noteTargetPath = ({ kind, id }: NoteTarget) =>
  kind === 'note' ? `/notes/${encodeURIComponent(id)}` : `/stem/topics/${encodeURIComponent(id)}`;

/**
 * The place that the owner names before a slash, such as `STEM/chain rule`. Only then do the suggestions of a
 * title leave its notebook. A Japanese keyboard types the wide slash.
 */
export function readScope(query: string): { isStem: boolean; search: string } {
  const match = /^stem[/／]/i.exec(query);
  return match ? { isStem: true, search: query.slice(match[0].length) } : { isStem: false, search: query };
}

/** The text that searches the pages of another title. The owner types the name of a page after it. */
export const startTitle = (name: string) => `[[${name.replace(/[[\]|`\n]+/g, ' ').trim()}/`;

export interface MentionTrigger {
  /** The place of the `@` or of the `[[`. */
  start: number;
  query: string;
}

/**
 * The characters before the @ must not continue a word, so email addresses do not open the menu.
 * Japanese and Chinese have no spaces between words, so their letters can stand before it.
 */
const AT_SIGN = /(^|[^A-Za-z0-9_.+\-`[])@([^\s@[\]|`]{0,30})$/;
/** A name after `[[` can have spaces, and the name of a title before a slash. */
const BRACKETS = /\[\[([^\][|`\n]{0,160})$/;
/** The start of the code of a mention, which is no name. */
const CODE = /^(?:note|topic|anime|manga|light-novel|vn|game|video|movie|tv show|book|reading):/;

/** The name that the owner types now, from the text before the caret. */
export function readTrigger(before: string): MentionTrigger | null {
  const match = BRACKETS.exec(before);
  if (match && CODE.test(match[1])) return null;
  if (match) return { start: match.index, query: match[1] };
  const sign = AT_SIGN.exec(before);
  return sign && { start: sign.index + sign[1].length, query: sign[2] };
}
