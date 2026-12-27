# First questions: design

Asked for by the owner on 26 December 2026 and drawn for them. On halal they answered: "hide it and replace the meat".

## Why

The owner's words: "before it shows all the content, it will ask the users for their preferences ... much better to add that has warning sign if it is out of the user's preferences. For vegetarian it will never show the meats." People should not have to look past food they do not eat.

## Approaches

| | How | Trade-off |
| --- | --- | --- |
| **A. One gate for the whole app** (picked) | The list of dishes is filtered where every page reads it, and the server applies the same rule | A new page cannot forget the rule |
| B. Each page filters | Every shelf, search and row asks for itself | One forgotten place shows pork to someone who asked never to see it |
| C. A filter that is switched on in Explore | Uses the filters there are | Home, chefs, the chat and the planner would still show everything |

## What people get

1. **How do you eat?** Anything, Vegetarian or Halal, as three photographs. One tap answers.
2. **Any allergies?** Eight pictures. The same list the chat and the planner use.
3. **Which food do you love?** Countries, as photographs of dishes this person may see.

The questions come once, after the welcome and before any dish. Each can be passed. Settings has a row, "How you eat", that opens them again.

## Rules

- **Vegetarian** never shows a dish with meat, fish, shellfish, or stock made of them.
- **Halal** never shows a dish with pork or alcohol. A dish that Kucino can cook with another meat stays, with that meat: sinigang comes with beef, chicken or lamb, and pork is not offered.
- A dish nobody has looked at is hidden from both. Doubt never shows food someone asked not to see.
- **Allergies** do not hide a dish. It gets a small warning sign and the reason, such as "Has milk". The chat and the planner go on leaving such dishes out.
- **Countries** come first. The others follow.
- A link to a hidden dish opens the version that suits, or else Explore.
- A dish that is being cooked is never taken away in the middle.
- A meat dish planned before the answer changed leaves its place open. Its answer comes back with the setting.
- The answers stay on this device. They are not in the iCloud copy, and "Erase my data" clears them, so the questions come again.

## Not in this

- Vegan, kosher and other ways of eating.
- A promise that a dish is certified. The halal mark and its note stay as they are.
- Another meat for dishes that have no recipe yet.

## To be checked by a qualified person

What each dish without a recipe usually holds (`content/menu/diet.json`) is an estimate. It is food and allergen data, which is Codex's to confirm.
