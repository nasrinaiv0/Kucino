# Native recipe demo

## Scope and acceptance plan

This is the native part of the [recipe evaluation](immersive-recipes.md) for FND-03,
CHF-01 and CK-01–07. Codex (GPT-6, native session in this Cloud task) owns the
shells, build engineering and tests. The owner assigned the feature to Codex.
Independent review is pending. The feature branch is `feature/immersive-recipes`
from `main` at `e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2`. PR #1 was merged
and contained only design and planning material. No prior app IDs, native build
code, migration, review or CI runs were found. External deployment triggers are
unknown. All work stays local.

The two apps in `apps/native` present the same first-party recipe experience in
Android WebView and iOS or iPadOS WKWebView. This isolated evaluation leaves the
platform decision in ADR-02 open. The web team in this task owns the shared
rendering, motion, offline storage, recipe version, session and API contracts.
Use disposable profiles and public recipes with synthetic cooking sessions only.
No real credentials, deployment, signing, distribution, paid runner or SDK
agreement is authorized.

First test navigation decisions and manifests under `tests/native`. Check the
Android compiler output and unsigned package separately from installation.
Exercise the Swift policy independently, then check UIKit and WebKit on a Mac
when available. Record device and simulator evidence separately from browser
and host tests. Inspect the initial route, source links, safe areas, accessibility,
3D controls, background recovery and offline behavior before device acceptance.
