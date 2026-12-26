# Planner: design

Approved by the owner on 26 December 2026, from a drawing of two ways and the chat.

## Why

People decide what to cook once, for the whole week, and then shop once. The owner's words: "I want there is a planner feature. Users can save their plans for the whole week what to cook for breakfast, lunch and dinner or even snacks. Users who created a plan in chat can be saved to the planner page." And: "Chat can also preselect or plan the whole week what to cook and users can edit or manage it anytime."

It is for people who are not technical and do not like to read. Pictures come first and words are few.

## Approaches

| | What you see | Trade-off |
| --- | --- | --- |
| **A. One day, big pictures** (picked) | A strip of seven dates, then four large pictures for the chosen day | Easy to read and to tap. You see one day at a time |
| B. The whole week | Seven rows of four small pictures | Everything at once, but small on a phone and with many plus signs |

The chat uses the grid of B, because there the whole week is the answer.

## What people get

- **A fifth button in the bottom bar**, a calendar with a heart, between AI Plan and Chefs.
- **The page.** "Planner", seven dates from today, with one dot for each planned meal. Four cards: breakfast, lunch, dinner, snack. Days turn by a tap on a date or a swipe. An open meal shows a plus.
- **An open meal** opens the dishes as pictures. Those that suit the meal come first. A tap chooses.
- **A planned meal** opens three things to do: see the recipe, change it, remove it.
- **One shopping list for the week**, on its own page, for the number of people chosen there.
- **In the chat:** "Plan my whole week", typed or tapped, answers with the week as a grid. Any picture can be changed by a tap. "Save to planner" keeps it. A single dish or a day's menu can be saved too, on a day the person picks.

## Rules

- Dates are the phone's own days. A day that has passed drops off.
- The plan stays on this phone. It is not in the copy in iCloud, and "Erase my data" clears it.
- The server chooses the week by fixed rules and is the only place where money is worked out. It keeps nothing. It is sent the dishes and never the dates.
- Dishes already in the planner are never changed by Kucino. It fills only what is open. What will be saved is on the screen before it is saved, and a day saved from the chat names what it replaces.
- An allergy or a food to leave out always holds. A dish planned before the allergy was set stays in sight with a warning and is not on the shopping list.
- Different dishes before cheap ones, no dish twice in a day, and within the budget where one was named for the week. A week that cannot fit the budget says so and offers the budget that would.
- An allergy that Kucino could not place stops the week as it stops a single dish.
- No connection: the plan still shows and can be changed. The shopping list shows the last one worked out for the same plan, marked as old, or says there is no connection.
- Reduced motion fades in place of sliding.

## Not in this

- Signing in, sharing a plan, reminders, ticking off groceries, other weeks than this one.
- Dishes still to come. They have no recipe yet, so they cannot be cooked or priced.

## Limits the owner knows

- Nine dishes for meals and three for snacks have recipes, so dishes repeat in a week.
- The plan lives on one phone until people can sign in.
- Most ingredients of the three snacks have no published price. The list says so.

## Left to the builder

Names, files, motion within the house rules (`docs/design/ui-kit.md`), and the exact words, in the 71 languages.
