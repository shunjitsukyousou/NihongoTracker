# Plan: quizzes

Status: steps 1 to 6 are built, without Inferno (2026-12-30), step 8 for Math and Physics, and the STEM Chinese of `pack-csca` (2026-12-31). Step 7 waits for the data of the owner.

## Goal

Quizzes like the ones of the Kotoba bot, on a page that looks like a Discord server. The app asks, and the owner types the answers. Each quiz belongs to a language or to a STEM subject. The app measures the time, keeps a report of each quiz, and shows which cards the owner misses most.

## Decisions

| Topic | Decision |
| --- | --- |
| Channels | One for each language and one for each STEM subject, not one for each deck |
| Commands | `!quiz` lists the quizzes of the channel. `!quiz <name>` starts one, with all its cards. A number after it asks fewer questions. `!conquests` lists the active conquests, and `!help` lists all commands |
| Small quizzes | The owner learns one concept or formula at a time. So a quiz can hold other quizzes, on any number of levels, and asks its own cards and all of theirs. `!quiz a+b` mixes quizzes. The mistakes stay with the quiz of each card |
| Thousands of quizzes | A list shows one level and one page at a time, with a search on all levels. The field of the chat completes the names after `!quiz` |
| Feedback | Right or missed after each question, also in a test, and a report at the end |
| Stop | A stop ends the quiz after the question on the screen is answered, skipped, or out of time, so a report always has at least one question |
| Files | The owner chooses the columns of a CSV or TSV file for the question, the answers, and the note. The app suggests them from their names. A row without a question or an answer is left out, and the form says how many |
| Formulas | LaTeX in the question, the answers, and the note, as `$\frac{a}{b}$`. The owner types an answer without LaTeX, as `a/b`. The app compares the writing and not the value, because a card can ask for one of two equal forms |
| Images and audio | A card names its files in the question or the note: `[image:eki.jpg]` or `[sound:eki.mp3]`. The audio of a question plays by itself. Images sync. Audio stays on the computer where the owner adds it, because the sync repository never deletes a file. The backups leave it out too, because each one would have a copy |
| Choices | A card of an own quiz can have 2 to 9 choices, for questions of real exams (2026-12-30). They keep their order, because the notes name them by their letters. The owner types the letter or presses the choice. One wrong choice ends the question. The generated quizzes have none in a practice, and a mock exam can ask them with A to D (2027-01-01). The questions of STEM Chinese have them, because most ask to choose between the texts (2026-12-31) |
| Time and bold | A card can have its own time, from 5 to 600 seconds. `**word**` is bold in the question, the choices, and the note |
| Shared texts | Some cards can share a long text, as in a reading exam (2026-12-30). It is beside the chat while one of its questions is on the screen. A quiz asks the questions of one text one after another |
| Typos | `!right` (or `!r`) counts the last missed question as right, also after the end of the quiz. The tab Reports has a button for it on each missed answer. The report keeps what the owner typed |
| Repeat | Without a running quiz, `!again` (or `!a`) starts the last quiz of the channel again, with the same quizzes, number, and kind. A conquest goes on and does not restart. The window keeps the last quiz with its chats |
| Pace | No pause. The next question comes at the same moment as the answer |
| Reports | The app keeps and syncs them. A deleted report no longer counts for the mistakes |
| Mistakes | A list of the most missed cards for each channel. A card leaves it after three right answers in a row |
| Anki | The owner adds missed cards to Anki, one or all, from the report and from the list |
| Kinds of quiz | Practice, test, and conquest. A test gives one try for each question, and it can be taken again after a day |
| XP | A quiz of a language gives XP for its time, as Anki does. A STEM quiz gives none, because study time in STEM gives no XP |
| Achievements | Quiz achievements come first, also for STEM. The other achievements can use the same rules later |
| Conquest | `!quiz <name> conquest` leaves out the cards that the owner got right at the first try. The session of each quiz or mix stays until all cards are right or the owner types `!quiz <name> conquest restart`. In the list, a press on a quiz chooses it, and a switch beside Start makes it a conquest (2027-01-01) |
| Review | The quizzes of the app come back, as in the CSCA app (2026-12-31). 3 right in a row end the practice, a review checks the quiz 2 times on a later day without its name, and then it returns when the owner is about to forget it. A miss needs 3 right ones in a row again. `!review` asks about 20 questions, `!review 50` or `!review all` more |
| Mock exam | The tab Mock exam, as in the CSCA app (2026-12-31). 48 questions in 60 minutes for Math and Physics, and 80 in 90 minutes for STEM Chinese, for 100 points. The topics come as often as in the real papers. The last 8 questions of Math and Physics are the longest ones and give 2.5 points. The owner types the answers of Math and Physics, or switches to A to D as in the real exam (2027-01-01). Typed answers stay the default |
| Lessons | The 180 short lessons of `pack-csca` in Chinese, which can be public (2026-12-31). A lesson opens before the first quiz that needs it, and later with a button, after a miss, or with `!lesson <name>`. The app adds lessons for the other topics of Math, so each quiz of Math has one (2027-01-01) |
| Wrong question | The owner reports a wrong question of the app, with a text. Its answer does not count, and the question waits in the tab Reports until it is solved. The list can be copied as a text (2026-12-31) |
| Time limit | A switch below the chat turns it off on this device. Without it, a slow right answer counts as each other one. Tests and mock exams keep the limit (2026-12-31) |
| Hardcore | A wrong answer counts as a miss and ends its question, as in a test. A switch below the chat turns it on or off on this device, also for the quiz that runs, and `!quiz <name> hardcore` does it for one quiz. A quiz that starts from the STEM map is hardcore (2027-01-01) |
| Real papers | The owner imports them from a private file, and this repository has no question of them (2026-12-31). One paper of each subject stays sealed until the last part of the plan, as in the CSCA app. Each other paper can be read with its solutions, or taken as an exam. Math and Physics have only the letters, so their exam is an answer sheet beside the PDF. A missed question has a button for the quizzes and the lesson of its type, and counts for no quiz |
| Exam plan | Three parts until the CSCA exam, as in the CSCA app: new quizzes, reviews, and mock exams (2026-12-31). The owner sets the days. The topic where one quiz stands for the most questions of a real paper comes first. `!new` asks the next 3 new quizzes, and `!new 5` more. Algebra is not in the plan, because the exam has no questions only for it |
| Right but slow | The tab Stats lists the quizzes of the app where the last right answers take two thirds of the time or more (2026-12-31). It needs 3 right answers at the first try, and the middle one of the last 5 counts |
| Question generators | A generator makes a new problem each time. Each one has a single formula or concept, and it is a quiz of its own in the tree. The app has them, so they are not decks of the server. During a quiz, `!again` asks one more of the last kind |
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
3. **Built, time:** the log type `quiz` for languages, a STEM log for a STEM quiz with the topics of its quizzes and the resource "Quizzes", and the time that waits on Home. Nothing is logged without a press of the owner. A quiz must also count for the breaks.
4. **Built, tests:** `!quiz <name> test`, with a pass mark, the wait of a day, and the history of the scores.
5. **Built, achievements:** the quiz achievements, on the same page as the others. `Server/src/quiz_achievements.rs` counts the reports, and `Server/src/achievements.rs` has all achievements.
6. **Conquest and more:** built are the conquest, with a session for each quiz and each mix, and the quiz statistics. Inferno (less time after each miss) is not built.
7. **Built-in decks:** when the owner provides the data.
8. **Question generators:** built for Math and Physics. See below for the next batches.

## Question generators

They come from the 148 generators of `pack-csca` (72 for Math, 76 for Physics). Those have four choices and many kinds of problem in one generator. Here the owner types the answer, and each kind of problem is a quiz.

All their texts are in Chinese, as in `pack-csca`, because the owner decided it (2026-12-30): titles, instructions, questions, and rules. The names for the commands stay in English. Use the terms of Chinese school books, and take an answer in Chinese or in Latin letters (`是` or `y`).

| Batch | What | State |
| --- | --- | --- |
| 1 | Math of `pack-csca`, split by formula, and new ones around it: 551 quizzes in 97 groups | Built (2026-12-29) |
| 1b | The problems of `pack-csca` with several steps, with an answer of several parts, or about statements: 67 quizzes in 10 groups | Built (2026-12-30) |
| 2 | Physics of `pack-csca`, split by formula: 360 quizzes in 69 groups. All kinds of question without a picture | Built (2026-12-30) |
| 2b | The questions of physics with a picture, and new ones around them: 44 quizzes in 9 groups. Graphs of motion, force, waves, and gases, field lines, and curved paths | Built (2026-12-30) |
| 3a | Trigonometry that `pack-csca` does not have, by the skills of the map: equations, inequalities, inverse functions, graphs, more formulas, triangles, and polar coordinates. 135 quizzes in 14 groups | Built (2026-12-30) |
| 3b | The other skills of the Math map that had no quiz: 298 skills, such as number theory, calculus, matrices, differential equations, and numerical methods. 900 quizzes in 18 fields. Each of the 388 skills now has at least one | Built (2027-01-01) |
| 3c | Skills with too few quizzes, or with none: algebraic fractions and their equations, linear systems with no or many solutions, changes of a graph, roots of complex numbers, counting in cases, variance, two kinds of integrals, relations, equivalence relations, countable sets, and injective functions. 78 quizzes in 11 new groups and 2 old ones, with 21 lessons | Built (2027-01-01) |

- STEM Chinese is not in these batches, because its questions cannot be made from numbers. See the next part.
- `Frontend/src/quiz/generators/` has them. `quiz(name, title, ask, kind, make, seconds)` is one generator, and `group` holds some.
- The group `csca` of each channel has the topics that come from `pack-csca`. New topics are beside it, as the owner asked (2026-12-30).
- The name gives the ID, and the reports have the ID. So never change a name.
- `generators/choices/` gives a problem four choices for a mock exam (`makeChoiceProblem`). One is right, and no two have the same meaning. The wrong ones come from `wrong` of the problem first. Then the engine finds the formula that gives the right value from the numbers of the question, and does one step of it wrong. A quiz with yes or no becomes four statements. 16 quizzes have no three good wrong answers, such as the ones with "+" or "-", so an exam with choices leaves them out (`choices.test.ts` has the list).
- A mix shows the title of each quiz before its instructions (`withTitles`), because a formula alone does not say what to find. A review hides the title, so the instructions must say what to find when the question does not.
- `checks.ts` compares what an answer means: a value, an expanded or a factored form, a reduced fraction, a list, a point, or a set of numbers. It also has `parts` (a centre and a radius), `condition` (m>n>0), `vector` (2/3 OA + 1/3 OB), `quantity` (a number with or without its unit, `units.ts`), `ratio` (1:3:5), `letters` (three points), and `periodic` (π/6+2kπ, or an interval with k). `periodic` compares the values for many k, so each start of the same solution is right. `expression.ts` reads the formula. `50%` counts only for 0.5, and `1 1/2` only for 1.5. An expanded form has no more terms than the answer.
- A quiz for one combination of steps is in a group that ends with `-combined`, so the owner can train the combination alone. Its note numbers the steps.
- A question with four statements became one statement with yes or no, so a mistake shows the fact that the owner does not know.
- A picture is a mark in the question, such as `[figure:plot t/s x/m 0,0;3,12]`, and `figures.ts` draws it. So the reports, the mistakes, and the sync keep it as a text. `drawFigure` gives null for a mark that it cannot draw. Never change what an old mark means.
- A run without a number asks each quiz once, and at least 10 problems. Each generator has its own time.
- The mistakes count a generator as one card, because its numbers never come back. "Quiz these" makes a new problem of it. A conquest counts it as one card too, and asks each open one once. Anki does not get its problems.
- A test and a conquest have no `!again` while they run, because each question counts.
- A number in physics can have any unit of the same kind: `54 km/h` for 15 m/s. It can be rounded to three digits or more: `0.333` for 1/3.
- `generators.test.ts` makes 40 problems of each generator. It computes the answer again when the question is a formula, and tries real numbers in inequalities, equations, domains, and ranges. `math/calculus.test.ts` computes derivatives, integrals, limits, series, and the solutions of differential equations again. `math/bruteForce.test.ts` reads the questions of batch 3c and finds their answers by trying all cases. Read some problems of a new generator with words by eye, because no test can compute them. Look at the pictures of a new kind too. `figures.test.ts` finds only the texts that hide each other.

The formula cards of STEM (`Stem/src/cards.rs`) stay apart from the quizzes, because they come back in the reviews.

## STEM Chinese

The third subject of `pack-csca` is 理科中文, the Chinese of science lessons. The owner asked for its questions (2026-12-31). The channel of Chinese has them, in the group `csca`, so their time gives XP for Chinese.

- The app has the 511 practice questions of the pack: 32 quizzes, one for each type of question, in the 6 parts of the exam. They are fixed questions with choices, as in the pack.
- The 320 questions of the real papers are private, so they are not in this repository. The owner imports them in the tab Mock exam.
- A quiz without a number asks all its questions, as an own quiz does. The choices have a new order each time, and the letters in the notes follow it.
- The mistakes, a conquest, and the achievements count each question alone, because it comes back. Anki does not get these questions yet.
- The questions of one text come one after another, also when they are from different quizzes.
- Each type has the time that the pack plans for it: 30 seconds for a character or a word, 35 for a blank in a sentence, 50 for one in a text, 55 for grammar, and 150 for reading.
