/** Whether a text is only the link of a page. `read_link` in `Server/src/reading_titles.rs` has the same rule. */
export function isLink(text: string): boolean {
  const link = text.trim();
  return /^https?:\/\/\S+$/i.test(link) && URL.canParse(link);
}

/** The domain of a link, which is the author until the owner types one. */
export function siteOf(text: string): string {
  return isLink(text) ? new URL(text.trim()).hostname.replace(/^www\./, '') : '';
}
