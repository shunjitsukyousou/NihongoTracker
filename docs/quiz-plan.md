# Plan: quizzes

Status: steps 1 to 6 are built, without Inferno (2026-12-30). Step 7 waits for the data of the owner, and step 8 is open.

## Goal

Quizzes like the ones of the Kotoba bot, on a page that looks like a Discord server. The app asks, and the owner types the answers. Each quiz belongs to a language or to a STEM subject. The app measures the time, keeps a report of each quiz, and shows which cards the owner misses most.

## Decisions

| Topic | Decision |
| --- | --- |
| Channels | One for each language and one for each STEM subject, not one for each deck |
| Commands | `!quiz` lists the quizzes of the channel. `!quiz <name>` starts one, with all its cards. A number after it asks fewer questions |
| Small quizzes | The owner learns one concept or formula at a time. So a quiz can hold other quizzes, on any number of levels, and asks its own cards and all of theirs. `!quiz a+b` mixes quizzes. The mistakes stay with the quiz of each card |
| Thousands of quizzes | A list shows one level and one page at a time, with a search on all levels. The field of the chat completes the names after `!quiz` |
| Feedback | Right or missed after each question, also in a test, and a report at the end |
| Stop | A stop counts the question on the screen as missed, so a report always has at least one question |
| Files | The owner chooses the columns of a CSV or TSV file for the question, the answers, and the note. The app suggests them from their names. A row without a question or an answer is left out, and the form says how many |
| Formulas | LaTeX in the question, the answers, and the note, as `$\frac{a}{b}$`. The owner types an answer without LaTeX, as `a/b`. The app compares the writing and not the value, because a card can ask for one of two equal forms |
| Images and audio | A card names its files in the question or the note: `[image:eki.jpg]` or `[sound:eki.mp3]`. The audio of a question plays by itself. Images sync. Audio stays on the computer where the owner adds it, because the sync repository never deletes a file. The backups leave it out too, because each one would have a copy |
| Typos | `!right` (or `!r`) counts the last missed question as right, also after the end of the quiz. The tab Reports has a button for it on each missed answer. The report keeps what the owner typed |
| Pace | No pause. The next question comes at the same moment as the answer |
| Reports | The app keeps and syncs them. A deleted report no longer counts for the mistakes |
| Mistakes | A list of the most missed cards for each channel. A card leaves it after three right answers in a row |
| Anki | The owner adds missed cards to Anki, one or all, from the report and from the list |
| Kinds of quiz | Practice, test, and conquest. A test gives one try for each question, and it can be taken again after a day |
| XP | A quiz of a language gives XP for its time, as Anki does. A STEM quiz gives none, because study time in STEM gives no XP |
| Achievements | Quiz achievements come first, also for STEM. The other achievements can use the same rules later |
| Conquest | `!quiz <name> conquest` leaves out the cards that the owner got right at the first try. The session of each quiz or mix stays until all cards are right or the owner types `!quiz <name> conquest restart` |
| Question generators | Later. A generator makes a new problem each time, for example with other numbers. A command then makes the problem again, so the owner can try the same kind once more. The name of the command is open |
| Built-in decks | The owner will provide the data later (2026-12-29). The code of Kotoba has the MIT license, but its lists come from many sources |

Defaults that were not discussed:

- 16 seconds for each question (the time of Kotoba), and the end of a quiz after 5 questions in a row without an answer.
- A test passes with 80%. The questions after a stop count as missed. The next try is possible 24 hours after the start of the last one. A mix has a test of its own, and the mistakes have none.
- A card leaves a conquest only when the first answer is right. A new card of the quiz is open at once.
- Anki has a card already when a note of the same type has exactly the same question.
- The time of the quizzes waits on Home for each day and each channel, from 30 seconds on.
- The names, the goals, and the points of the 25 quiz achievements. The ones about a score need at least 10 questions, and a conquest needs 20 cards.

## Data

- `Server/src/quizzes.rs` keeps decks and reports as documents of the store, so the sync and the backups have them. A STEM deck names only the ID of its subject. `Stem/` knows nothing about quizzes.
- The channel is the code of a language or the ID of a STEM subject.
- The server computes the mistakes from the reports on each request. It takes the answers from the deck of now, so an edit also corrects the list.
- `Frontend/src/quiz/` has the rules of a quiz, with tests: the commands, the check of an answer, the run with its clock, and the import of cards.

## Build order

1. **Built:** decks with an import, the commands, practice, reports, and mistakes.
2. **Built, Anki:** add missed cards to Anki. The owner chooses a deck and a note type once for each channel. A card that Anki has already is left out.
3. **Built, time:** the log type `quiz` for languages, a STEM log for a STEM quiz, and the time that waits on Home. Nothing is logged without a press of the owner. A quiz must also count for the breaks.
4. **Built, tests:** `!quiz <name> test`, with a pass mark, the wait of a day, and the history of the scores.
5. **Built, achievements:** the quiz achievements, on the same page as the others. `Server/src/quiz_achievements.rs` counts the reports, and `Server/src/achievements.rs` has all achievements.
6. **Conquest and more:** built are the conquest, with a session for each quiz and each mix, and the quiz statistics. Inferno (less time after each miss) is not built.
7. **Built-in decks:** when the owner provides the data.
8. **Question generators:** cards that make their problem, and a command that makes the last problem again.

"Formula cards" in [later.md](later.md) can become STEM decks.
