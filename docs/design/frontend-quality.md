# Kucino visual and interaction contract

Status: proposed design references, not final brand approval or production screenshots. Read AGENTS.md, CLAUDE.md, product requirements and the [illustration gallery](README.md). Historical illustrations are retained as provenance; current PRD and revised diagrams take precedence. All costs, nutrition, maps, offers, dashboards and activity shown are synthetic examples.

## Design direction

Use forest #142D25, gold #DCC89D, cream #F7F4EC, sage #39856B and charcoal #202420 as candidate tokens. Gold is primarily an accent on dark surfaces, not tiny low-contrast text on cream. Typography candidates Manrope / Plus Jakarta Sans and Playfair Display; do not ship font files until licensed. Build platform-specific semantic components with consistent spacing, safe areas, dynamic type, theme tokens, accessible contrast, touch/focus feedback and text equivalents. Brand clearance and owner approval are outstanding. The earlier chef-hat mark and current K-leaf mark are alternative concepts; no invented mascot.

## Navigation and screen contracts

| Area | Must demonstrate |
| --- | --- |
| Home | Five proposed tabs; budget entry; search, location fallback, categories, rewards overview; My Kitchen shortcuts |
| Explore | List/map sync, filters, category selection, place details, saved places, verified/stale/unknown data, permission denial and accessible map alternative |
| Rewards | Offer rules/terms, card labels only, pending/settled status, invalid/expired/redeemed states, online QR validation and explicit confirmation |
| AI Plan | Visible defaults, editable budget/quantity/price/servings, deterministic canonical recalculation, locks, pack sizes, nutrition estimates, infeasible and unknown data, replan preview |
| Chefs | Cuisine and specialty filtering, recipe version, original/adaptation attribution, licensing and entitlement states |
| My Kitchen | Bookmarks/collections, search, notes, confirmed history separate from viewed/in-progress/abandoned, Cook Again and accessible version choices |
| Cook | Preflight; step player, previous/next, optional audio/video, captions, playback controls, independent timers, conflict and offline recovery, explicit finish review |
| Pantry and Market | Inventory and shopping list; purchased versus consumed quantities, confirmation, expiry caveats, receipt review, offline conflict state |
| Business / Studio / Admin | Scoped authenticated roles, verification, moderation, draft/publish, redemption and analytics provenance |

Use the complete PRD screen inventory for all additional screens. No design-only mockup can replace acceptance tests. Any ambiguous layout, actual reference mismatch or new visual decision is documented and reviewed.

## Visual QA

Claude owns responsive layout, interaction, motion, a11y and frontend optimization; Codex owns domain correctness, native build/release and security review. Check 320/390/430 phone, 834 tablet, 1440 desktop where applicable; actual native iOS/Android devices or simulators, landscape, light/dark, dynamic type, RTL, keyboard, safe areas, offline/empty/loading/error/permission states. Provide actual runtime screenshot evidence with screen, viewport, theme, platform and exact SHA. Test screen readers, keyboard, captions and reduced motion, touch targets, color contrast; profile bundle and interaction latency. For web, provisional p75 LCP <=2.5s, INP <=200ms, CLS <=0.1, distinguish lab from field results. No animation at the expense of usability or correctness.

The reference assets below are intentionally static vector reconstructions from chat illustrations. The separate local HTML demo preserves the two interactive examples (budget/quantity cost recalculation and recipe-step navigation). It does not implement audio, timers, nutrition recalculation, storage or live services. Do not ship these demos as product code.

## Recipe detail acceptance for draft PR #2

The owner reassigned the entire feature to Codex, including this visual work. [Current implementation, omissions and verification status](../engineering/CONTINUE.md). Keep the existing five destinations. The isolated route exercises nested recipe detail, a collection and the guide. Preserve the candidate palette, local Playfair and Manrope type, clear contrast, restrained motion and system light or dark preference.

- Subtract platform insets, then allocate 30% to one clipped, interactive WebGL stage and 70% to the independently scrolling article. On a phone on its side the stage takes the leading 42% of the width instead (`apps/mobile/styles/shapes.css`). Keep the method, safety notes, provenance and every measurement reachable when the renderer fails. Test short landscape, a 320 px phone, 390 and 430 px phones, 834 px tablet, 1440 px desktop and enlarged text. RTL mirroring tests assess layout only.
- Rotate by drag or arrow keys. Pinch or use plus and minus. Reset by double tap, Home or the reset control. Inspect by tapping the dish or using the explicit action. Ensure a drag, swipe and pinch cannot trigger an accidental tap. Reverse during either transition and preserve camera context. Honor reduced motion.
- In each settled group, compare all projected model bounds, the plate, DOM controls and upright text rectangles. Every label must match the server’s locale and scale, stay within its area and remain stable in yaw. If the text size prevents even one side-by-side label, show a single model and scroll its complete selected text into view. Preserve 44 CSS pixel interactive targets. Check all pages and both selection directions.
- Run `npm run test:e2e`. [Quality scenarios](../../tests/e2e/quality.spec.ts) include axe rules, visible button names, two themes, camera, keyboard, interruption, disposal and loss of the graphics context. Chromium DevTools can generate true two-pointer input. Linux WebKit uses the keyboard zoom path. VoiceOver, TalkBack, Switch Control, real touch, Dynamic Type and native safe-area testing remain device checks.
- Attach runtime images, label reports, frame measurements and device details against an exact source revision. [Scene and authoring contract](../engineering/recipe-scenes.md) defines the current demonstration. An illustration or offline Blender render cannot satisfy this gate.
