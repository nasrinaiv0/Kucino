# PersonaPlex: what it is and what connecting it would take

The owner asked on 25 December 2026 to use NVIDIA's open-source PersonaPlex so that people can keep talking to Kucino while they cook. This note records what was found, what was built instead for now, and what has to be decided. Written by Claude. Nobody has reviewed it.

## What was found

NVIDIA's own pages could not be opened from the build machine. These facts come from search results that quote them, so each must be checked at the source.

| Question | Finding | Source |
| --- | --- | --- |
| What it does | Listens and speaks at the same time. A text prompt sets the role and a voice sample sets the voice. | [NVIDIA research page](https://research.nvidia.com/labs/adlr/personaplex) |
| Size | 7 billion parameters. It cannot run in a browser. A cut-down copy for Apple computers is said to need 16 to 24 GB of memory, which is more than a phone has. | [Model card](https://huggingface.co/nvidia/personaplex-7b-v1), [Soniqo guide](https://soniqo.audio/ja/guides/respond) |
| Server | One computer with an NVIDIA graphics card. Guides disagree on memory: from 16 GB up to an 80 GB card. One blog says 2 to 6 people at a time for each card. NVIDIA's figure was not found. | [Self-hosting guide](https://everyday-learnings.blogspot.com/2026/01/self-hosting-nvidia-personaplex-7b-v1.html), [Install guide](https://growwstacks.com/blog/nvidia-personaplex-voice-ai-install-guide) |
| Languages | English in, English out. Nothing was found for Filipino or Italian. | [Model card](https://huggingface.co/nvidia/personaplex-7b-v1) |
| What was said | It gives no written record of what the person said. | [LiveKit documentation](https://docs.livekit.io/agents/models/realtime/plugins/personaplex) |
| Licence | The weights are under the NVIDIA Open Model License and need an account and acceptance. One report says the code is MIT. | [Model card](https://huggingface.co/nvidia/personaplex-7b-v1), [MarkTechPost](https://www.marktechpost.com/2026/01/17/nvidia-releases-personaplex-7b-v1-a-real-time-speech-to-speech-model-designed-for-natural-and-full-duplex-conversations/) |

## Why it is not connected

1. **It could be wrong about safety.** It makes up its own sentences, and nothing was found that holds it to a given text. A wrong temperature for chicken, said in a confident voice, can make someone ill. The project's rules forbid invented amounts and safety claims.
2. **It costs money every hour.** The server has to run while people cook. The owner has not approved a cost, and there is no graphics card here to test it on.
3. **It sends the voice away.** Kucino promises that no sound leaves the phone. That promise, the store privacy answers and the page's microphone rule would all have to change first.
4. **It speaks English only,** as far as could be found.

## What works today instead

"Talk to Kucino" in the cooking guide uses the phone's own speech, which is free, private and works offline. The answers come from the recipe. It takes turns: it stops talking when a question starts and goes on afterwards. It does not chat about other things.

## How to try PersonaPlex safely

1. The owner reads and accepts the licence, and approves a budget for one rented card for a day.
2. Codex runs the server away from the app and tries at least 100 kitchen questions in English against the twelve recipes, counting every wrong amount, time and temperature.
3. If it is ever used with people, let it handle only small talk. Amounts, times, timers and safety stay with `apps/mobile/voice/answer.ts`, and a question about any of them is taken away from the model.
4. Before that: a consent screen, a privacy review, a signed-in connection with limits for each person, and the store forms.

`apps/mobile/voice/driver.ts` is the one place where a voice is chosen, so a different one can be added there without changing the cooking guide.
