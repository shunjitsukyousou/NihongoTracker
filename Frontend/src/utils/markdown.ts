import DOMPurify from 'dompurify';
import { marked, type Tokens } from 'marked';

marked.setOptions({
  gfm: true,
  breaks: true,
});

const SPOILER_REGEX = /\|\|([\s\S]+?)\|\|/g;

export const MENTIONABLE_MEDIA_TYPES = [
  'anime',
  'manga',
  'light-novel',
  'vn',
  'game',
  'video',
  'movie',
  'tv show',
  'book',
] as const;

export type MentionableMediaType = (typeof MENTIONABLE_MEDIA_TYPES)[number];

/** `common` namespace keys for the media type badge. */
export const MENTION_MEDIA_TYPE_LABEL_KEYS = {
  anime: 'mediaTypes.anime',
  manga: 'mediaTypes.manga',
  'light-novel': 'mediaTypes.light-novel',
  vn: 'mediaTypes.vn',
  game: 'mediaTypes.game',
  video: 'mediaTypes.video',
  movie: 'mediaTypes.movie',
  'tv show': 'mediaTypes.tvShow',
  book: 'mediaTypes.book',
} as const satisfies Record<MentionableMediaType, string>;

const MEDIA_MENTION_REGEX = new RegExp(
  `^\\[\\[(${MENTIONABLE_MEDIA_TYPES.join('|')}):([^\\]|\\s]+)(?:\\|([^\\]\\n]{0,200}))?\\]\\]`
);

interface MediaMentionToken extends Tokens.Generic {
  type: 'mediaMention';
  raw: string;
  mediaType: MentionableMediaType;
  contentId: string;
  label: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

marked.use({
  extensions: [
    {
      name: 'mediaMention',
      level: 'inline',
      start(src) {
        const index = src.indexOf('[[');
        return index === -1 ? undefined : index;
      },
      tokenizer(src): MediaMentionToken | undefined {
        const match = MEDIA_MENTION_REGEX.exec(src);
        if (!match) return undefined;
        return {
          type: 'mediaMention',
          raw: match[0],
          mediaType: match[1] as MentionableMediaType,
          contentId: match[2],
          label: match[3]?.trim() ?? '',
        };
      },
      renderer(token) {
        const { mediaType, contentId, label } = token as MediaMentionToken;
        const href = `/${encodeURIComponent(mediaType)}/${encodeURIComponent(contentId)}`;
        const text = escapeHtml(label || contentId);
        return `<span data-mention="media" data-media-type="${escapeHtml(mediaType)}" data-media-id="${escapeHtml(contentId)}" data-label="${text}"><a href="${href}">${text}</a></span>`;
      },
    },
  ],
});

/** Markdown token that cites a work. The label keeps the raw text readable. */
export function buildMediaMention(
  mediaType: MentionableMediaType,
  contentId: string,
  title: string
): string {
  const label = title.replace(/[\]|\n\r]+/g, ' ').trim().slice(0, 200);
  return `[[${mediaType}:${contentId}${label ? `|${label}` : ''}]]`;
}

export function isMentionableMediaType(
  value: string | undefined
): value is MentionableMediaType {
  return MENTIONABLE_MEDIA_TYPES.includes(value as MentionableMediaType);
}

interface MarkdownRenderOptions {
  /** false removes inline images. Posts show images only through their own image list. */
  allowImages?: boolean;
}

export function renderMarkdownWithSpoilers(
  markdownText: string,
  { allowImages = true }: MarkdownRenderOptions = {}
): string {
  if (!markdownText || !markdownText.trim()) {
    return '';
  }

  const withSpoilers = markdownText.replace(
    SPOILER_REGEX,
    '<span class="spoiler">$1</span>'
  );

  const rawHtml = marked.parse(withSpoilers, { async: false }) as string;

  return DOMPurify.sanitize(rawHtml, {
    ...(allowImages ? {} : { FORBID_TAGS: ['img', 'picture', 'source'] }),
    ALLOWED_ATTR: [
      'class',
      'href',
      'src',
      'alt',
      'title',
      'target',
      'rel',
      'data-mention',
      'data-media-type',
      'data-media-id',
      'data-label',
    ],
  });
}
