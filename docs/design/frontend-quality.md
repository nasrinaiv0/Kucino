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
