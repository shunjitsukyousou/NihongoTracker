# Plan: story notes and STEM notes

Status: steps 1 to 5 of the [build order](#build-order) are built (2027-01-01). The other steps are open.

The notebook helps the owner understand a story or a subject. The owner writes pages about characters, places, and terms, and mentions them in the logs. A mention shows a preview under the pointer. Each page lists the logs that mention it, from the oldest to the newest, so the owner sees how the view of a character changed. The owner approved a prototype on 2027-01-01.

## Words

| Word | Meaning |
| --- | --- |
| Page | A text about one thing, with a name, other names, and a category |
| Notebook | The pages of one title, or the pages of STEM |
| Mention | A link in a text to a page or to a STEM topic. The app does not call it a link, because a link opens a web page |
| Topic | A topic of the STEM tree. Its note is its page, so nobody makes a second one |

## Decisions of the owner (2027-01-01)

- **One switch for each title** decides if the title has story notes. A log has no switch of its own. Turning it off deletes nothing.
- **Six categories for each title:** character, place, term, event, theory, and note. The owner can delete them and add new ones for a title. The defaults have no setting, because the owner changes the code for that.
- **Pages stay** when the owner deletes the last log of their title.
- **STEM has one notebook for all subjects.** It is not apart from the rest: study logs, exercises, topics, and stories can all mention each other.
- **Other stories:** `@` shows the pages of the title first, and then the ones of the connected titles. Titles of one series are connected. For any other title, the owner chooses it first: `@title/page`.
- **STEM in a story:** the suggestions of a title have nothing of STEM until the owner types `@STEM/`. A new page after it goes to STEM.

## Rules

- The text keeps a mention as `[[note:<id>|<words>]]` or `[[topic:<id>|<words>]]`, in the form that the mentions of titles have already. The ID makes it work in all titles and after a new name. The words stay as the owner wrote them, and they stay readable when the page is gone.
- No record keeps the links. The server reads them from the texts on each request.
- A page that comes from a character of VNDB or AniList takes the name and the picture, and never the description, because that is often a spoiler.
- A title has its notes off until the owner turns them on. A title with pages from before the switch has them on.
- Without story notes, the suggestions of a log have only works. The mentions that a text already has still show.
- The list of STEM has the topics with a note in a category of their own. The owner cannot change it, because the topics come from the tree.
- A page of a deleted category stays, without a category.
- The note for the next log saves itself and goes into the description of the next log of the title. The save of that log removes it. A log that the app saves without the form, such as with "Log all", does not take it.
- The suggestions search the series of a title in its sources for at most two seconds, so a slow source never stops them.
- The connections of a title change only the suggestions. A mention works without one.
- A mention in a review or a practice shows only its preview, because another page ends the review.
- The pages of STEM are in the database of the server, as the quizzes of STEM are. `stem.db` keeps the topics, their notes, the logs, and the exercises, and `Server/src/stem.rs` joins both. So one kind of record has all pages, and a mention needs no second format.

- A theory is open, confirmed, or wrong. Only the pages of the category Theories have a state, also after it gets another name. A page that moves to another category keeps its state for a return. An own category has no states.
- A mention in a saved line goes into its note. The line stays as the title says it.

- A replaced text of a page, a topic note, or a note for the next log stays until the owner decides. Only the text stays, not a changed name, category, or state. A notification tells about it. A text that the newer one knew or still contains makes no copy.

## Build order

1. **Pages and mentions (built).** The records, the previews, "Mentioned in", and the suggestions, for both sides. New pages come from the suggestions in a log or in a note.
2. **The Notes tab of a title (built):** the switch in the menu of the title, the list with categories and a search, own categories, the note for the next log while you read, pages from the characters of a source, connected titles, and `@title/`.
3. **The notebook of STEM (built):** the page `/stem/notes` with its categories, a search, the topics that have a note, and the note for the next study log. The page of a topic already had its needs, what it opens, and its formula cards.
4. **More for stories (built):** theories that are open, confirmed, or wrong, with a filter in the list, and mentions in the notes of the saved lines.
5. **Safety (built):** two computers can change one note before a sync, and the newer change then replaces the older one. The app keeps the replaced text, and the owner brings it back or deletes it.
6. **Perhaps later:** a graph of the pages, and an export as Markdown files for Obsidian.
