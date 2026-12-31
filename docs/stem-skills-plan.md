# Plan: the skill map of STEM

Status: steps 1 to 4 of the [build order](#6-build-order) are built (2026-12-28), and step 5 as a road and step 6 (2026-12-31). The other steps are open. The owner chose to build step 4 before the weeks of study with the first three. On 2026-12-28 the owner decided that the list of next skills is on the STEM home only. The other [open questions](#open-questions) are not decided yet. On 2026-12-27 the owner chose the scope of Math: nine undergraduate courses at the level of a top university, with all their prerequisites. The owner also said that their books can be in other languages, such as Chinese or Portuguese.

## Goal

The STEM side records what the owner did, with time, exercises, and XP. It never says what the owner knows. This plan adds that. The owner wants four things:

1. **Granular control** of what is being studied.
2. **Prerequisites:** whether the skills that a new skill needs are solid.
3. **A next step:** where to go from there.
4. **Automation:** as little typing as possible.

[stem-plan.md](stem-plan.md) still has the rules of logs, exercises, reviews, and XP. This plan changes only what it names.

## An example

The owner wants to learn integration by parts, and sets it as the target.

- Its direct need is integration by substitution. With all skills below that, it needs 50.
- The owner marked the chain rule as known on the first day. That covers the 19 skills below it too, so the path is much shorter.
- The STEM home shows the next skill of the path that is ready, and the section of the owner's book that teaches it.
- After the session, the owner enters "1 to 20, wrong: 4, 7, 13". The app knows the skill from the section.
- The skill becomes solid after enough right answers on two days, and the next one opens.

## 1. Skills and links

A **skill** is a topic of the third level, below a subject and a field. It is the same record as today, so logs, exercises, goals, statistics, and XP work without a change. The limit of three levels stays.

- The app brings the skills and what each one **needs**. [stem-math-map.md](stem-math-map.md) describes the one for Math: 388 skills in 19 fields, and 754 links. 269 of the links go to another field. Ten of the fields are new.
- Only direct needs are links. The app finds the others by following them.
- A link can go to another subject, such as from pH in Chemistry to logarithms in Math.
- The owner can add a skill, and add or remove a link. A link that would make a loop is refused.
- A topic that the owner made is a skill too. It has no needs until the owner adds them.

### How the app keeps them

| Part | Where | Why |
| --- | --- | --- |
| Skills of the app | Topics with fixed IDs, made from their keys with `id_of` | All computers make the same record, as with the fields of today |
| Links of the app | In the program, not in the database | A new release can correct a link without a change of any record |
| Changes of the owner to links | A new kind of record for each pair, "added" or "removed" | Two computers can change different links of one skill, and a rename does not collide with a link |
| "I know this" | A new kind of record for each skill, with its date | The same reason |

- An update adds the new skills to a database that exists already, with the oldest stamp (`SEED_STAMP`). It must skip an ID that exists, so it never undoes a rename or a deletion.
- When the owner already has a topic with the same name in that field, both stay, and the owner can merge them.
- Links follow the tree. When a skill is merged, its links go to the other skill. When it is deleted, the skills above it get its needs, so a path never breaks.
- Two computers can add links that make a loop together. The app leaves out one link in the same way on all computers, as `topics::Tree` does for parents.
- New kinds of records need a higher `SCHEMA_VERSION`, which also makes a backup before the update.

## 2. The state of a skill

| State | Meaning |
| --- | --- |
| Not started | No try, no log, and no quiz |
| Learning | Some study, but not enough right answers yet |
| Solid | Enough right answers, or marked as known |
| Fading | It was solid, but there was no practice for a long time |

The app computes the state from the tries on each request and never stores it. So an edit, the sync, or a better rule changes all states at once. Reviews and XP work in this way today.

### The rule

These numbers are first guesses. There is no real data to tune them with yet, so they stay in one place in the code.

**Solid** needs all of these:

- At least 5 different exercises of the skill.
- Right tries on at least 2 days.
- A score of at least 80% over the last 10 exercises. Only the newest try of each exercise counts, so solving an old mistake repairs the score.

**The score** gives each exercise a weight:

- A right answer to a hard exercise counts more than one to an easy exercise. A wrong answer to an easy exercise counts more than one to a hard exercise. From difficulty 1 to 5, a right answer weighs 4 to 8, and a wrong one 8 to 4.
- A wrong try with the cause "misread" counts half, because it says little about the skill.
- A right try marked as unsure counts as half right.

**Fading** comes after 30 days without practice. Practice is a right answer. Each time that the owner practices a fading skill and it is solid again, the time doubles, up to 240 days.

**Practice below:** a right answer also counts as practice for all skills below that one, so algebra does not fade while the owner studies calculus. It never makes them solid. Without this rule, a map of 388 skills would always have a long list of old school skills to repeat.

**Known:** the owner can mark a skill as known. This also covers all skills that it needs. A known skill does not fade. Later tries count more than the mark: 3 wrong exercises after it end the mark, and then the rule above decides. A wrong try with the cause "misread" counts half here too.

An exercise that has only a field, and no skill, changes no state.

### Always show the reason

A state without a reason is hard to trust. The page of a skill says it in one line, for example "4 of 5 exercises, 75% right" or "Last practice 41 days ago". A skill that is solid only because a skill above it was marked as known says so.

## 3. The next step

### Targets

The owner sets one or more skills, or a whole field, as a target. The app follows the needs down to the skills that are not solid. This is the **path**. A whole course, such as Differential equations, is a target too: its 29 skills need 148 from other fields. Without a target, the app uses the sections of the active resources that are not done.

The path stops at each skill that is solid or fading, because the skills below it are no longer needed. An archived skill is not part of the path.

### On the STEM home

One new part comes first, with at most three rows in each list:

1. **Fix first:** skills that are learning or fading, and that the path needs.
2. **Ready:** skills that are not started, with all needs solid.

Skills that open the most other skills of the path come first. Each row names the section that teaches the skill, and has a button for the timer. A ready skill also has "I know this". A skill to fix has a button for practice.

### On the page of a skill

- The state and its reason.
- **Needs**, with the state of each one.
- **Opens**, the skills that need this one.
- The sections of the resources that teach it. The page has this part today.
- Buttons: set as target, "I know this", practice, and log.

### After a mistake

When the owner gives a wrong answer the cause "concept", the review and the log show the needs of that skill that are not solid. This is only a suggestion, because the app cannot know the real cause.

### Practice and the mistake notebook

- **Practice** (`/stem/practice`) is a run of 5, 10, or 20 exercises from the chosen skills, also when none is due. A field stands for all its skills.
- It has exercises with a try, numbers of the book without one, or a mix with half of each. The skills take turns. The choice of the tried ones is random, and the ones of today come last. The new ones are the first ones of the section.
- A new number needs a section with the skill and with a number of exercises, or with a range for the skill. Dropped resources and retired exercises give nothing.
- The first answer to a new number makes the exercise, without a log. It counts for the state, the XP, and the statistics as each other first try does. A wrong one starts its reviews.
- An answer in a practice counts as a review, so it moves the due day.
- **Mistakes** (`/stem/mistakes`) has all exercises with a wrong try, by skill, with a filter for the reason. A repaired mistake stays there, below the open ones.

## 4. Less typing

| Today | With this plan |
| --- | --- |
| The owner types each specific topic | The app has them |
| Each section needs its topics by hand | The app suggests the skills of all sections of a book, and the owner confirms them once on one page |
| Each new exercise needs a difficulty | Difficulty is optional. Without one, the exercise counts as 3 for XP and for the score |
| The owner marks the rows one by one | One line: a range and the wrong numbers. The rows stay for details |

- **Matching** compares the name of a section with the names of the skills and their other names, without the internet. The name of the chapter helps. The books of the owner are in English, Chinese, or Portuguese, so each skill needs names in these three languages. A section without a match stays empty, and the page lists it.
- **A section with more than one skill:** the owner gives each skill its range of exercises, or leaves it. Without ranges, an exercise counts for all skills of the section, so the states are less exact.
- **An exercise without a rating** keeps the value 3 and a mark that nobody rated it. So an older version of the app on another computer can still read the record.
- **The problem timer** already gives the numbers, results, and times. With the skills of the section, its log needs only a look and a save.

### Start with what you know

A new map is empty, and the owner knows much of it already. A page for each field lists its skills, with the most advanced first. A press on one marks it and all its needs. A few presses in each field are enough.

### Quizzes

A quiz marks its own answers, so it feeds the map without a log. An own quiz names its skill in its form, or takes the one of the quiz that holds it. A card has no skill of its own, because the owner makes a quiz for each concept. `Frontend/src/quiz/generators/skills.txt` gives each quiz of the app for Math a skill. `Stem/` knows nothing about quizzes, so `Server/src/stem.rs` gives it the answers, as it gives the day rule. The states use the skill that a quiz has now, so old answers count too.

A right answer to a card counts as practice, so it stops a skill from fading, with all skills below it. An answer also starts its skill, so the skill is at least learning. It does not make a skill solid, because a formula in the memory is not the same as solving a problem with it.

### CSCA

The results of the CSCA app do not come here (decided 2026-12-31). The owner brings its good features into this app and then deletes it.

## 5. What changes for step 9

| Idea of [later.md](later.md) | With the map |
| --- | --- |
| Extra practice | Part of this plan (step 4). It selects by skill, and also offers exercises of the book that the owner did not try yet |
| Mistake notebook | Part of this plan (step 4), by skill and cause |
| Knowledge map | Built as the road of step 5. The color is the state, not the part of right answers |
| Notes on a topic | Built (2026-12-31). A skill, a field, and a subject can have one |
| Formula cards | Built (2026-12-31). A card names its skill. Like a quiz, it is practice and never makes a skill solid |
| Exam countdown | After this plan. An exam can be a set of target skills with a date |
| The others | No change |

## 6. Build order

Each step is one pull request that is useful without the next ones.

1. **The map of Math (built).** The skills, the links, the page of a skill with Needs and Opens, the edit of links, and "I know this" with the page for each field.
2. **States and the next step (built).** The rule with its tests, the reasons, targets, and the new part of the STEM home.
3. **Less typing (built).** The matching of a book in English, Chinese, or Portuguese, the optional difficulty, and the line with the wrong numbers.
4. **Practice and mistakes (built).** Practice by skill, the needs after a mistake, and the mistake notebook.
5. **The picture (built).** A road with the modules in the order to take them, and a road with the skills of each module, colored by state. The owner chose a road in place of a drawing with all links. A press on a stop shows its links.
6. **Quizzes (built).** Skills on quizzes, their answers as practice, and a button that starts the quizzes of a skill.
7. **The other subjects.** One map in each pull request: Physics, Chemistry, and Biology.

**Stop and look before step 7.** The owner studies with the first steps for two or three weeks. This shows if the skills have the right size and if the states are believable. Correct the rule and the map of Math before the other subjects get one.

## 7. Work in the code

- `Stem/src/skills.rs`: the map, the links, the loops, and the known marks (built).
- `Stem/src/mastery.rs`: the rule of part 2, with its numbers at the top (built).
- `Stem/src/path.rs`: the targets and the next skills (built).
- `Stem/maps/`: one file with the skills of each subject. The one of Math is built.
- `Stem/src/store.rs`: the kinds for the links, the known marks, and the targets (built).
- `Stem/src/matching.rs`: the matching, with the names in `Stem/maps/math.names.txt` and the headings of real books in `matching.cases.txt` (built).
- `Stem/src/exercises.rs`: the optional difficulty, the filters for mistakes, and the first try of a practice (built).
- `Stem/src/practice.rs`: the choice of the exercises of a practice (built).
- The types of the frontend come from `UPDATE_TYPES=1 cargo test contract`.
- `Frontend/src/stem/roadmap.ts`, `roadLayout.ts`, and `MapScreen`: the road (built).
- `Frontend/src/stem/`: the page of a skill grows out of `TopicScreen`, the new part is in `StemHome` (built), and the matching has a page that opens from the resource (built).
- Tests of the rule: `Stem/src/mastery.cases.txt` (built).

## 8. Risks

- **The map can be wrong.** Order and size of skills are partly a matter of taste. So each link can be edited, and a need that is not solid never blocks study. It only shows.
- **Names in three languages can be wrong.** The matching must show each suggestion before it saves one.
- **Too few answers.** Some skills have few exercises in a book. "I know this" is the way out.
- **388 topics are many in a list.** The pickers have a search already. The topic page and the pickers open with the fields closed. The statistics and the levels must show only topics with study.
- **Many states on each request.** The app must read the tries once for all skills, not once for each skill.
- **False precision.** Four states and a reason in words, with no percent for "how well you know it".

## Open questions

The plan assumes the proposal of each question.

| # | Question | Proposal |
| --- | --- | --- |
| 1 | Does practice move the due day of an exercise in the reviews? | Yes. A later try in a log already counts as a review. Built in this way, and not confirmed by the owner yet |
| 2 | Can a quiz make a skill solid? | No, it only counts as practice |
| 3 | "What to do now", one card on Home, was declined on 2026-12-22. Is a list of next skills on the STEM home fine? | Decided on 2026-12-28: yes, on the STEM home only |
| 4 | Does a solid skill give XP? | No. XP stays for exercises |
