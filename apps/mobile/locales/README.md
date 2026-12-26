# Words for each language

One file for each language the app can be read in, beyond English, Filipino and Italian, which are written in the code itself. A file is named by its language tag, such as `de.json` or `pt-BR.json`, and the tags are listed in `apps/mobile/shell/tongues.ts`.

A file gives the English text of the app and the same text in that language:

```json
{
  "Save": "Speichern",
  "Step {n} of {total}": "Schritt {n} von {total}"
}
```

- A name in braces is a gap the app fills. A translation keeps each gap exactly as it is spelt.
- A text that counts something has one line for one thing and one for many. A language with more forms than that adds them after a `#`: `"{n} dishes#few"`, `"{n} dishes#many"`, `"{n} dishes#two"`, `"{n} dishes#zero"`.
- A language is offered in settings only when its file is here. The file is fetched when someone chooses that language, and kept on the device for use offline.
- Recipes, safety notes and what is read aloud are not in these files. They stay in English for these languages.

These files were written by machine in December 2026. The lines about allergies, heat, meat, halal, prices and privacy were read a second time in all 71 languages, again by machine, and 245 of them were corrected. No native speaker has checked any of it. The weakest are likely Lao, Zulu, Amharic, Khmer, Burmese, Romansh, Mongolian, Kyrgyz, Kazakh, Georgian and Armenian, so those readers are needed first.

 `node tools/locales.ts` lists what a file lacks, has too much of, or has wrong, and the tests fail on any of the three.

This folder must stay in the repository, even with no language in it: the build looks here.
