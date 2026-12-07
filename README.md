# Kucino

**Discover. Save. Plan. Cook.**

Kucino is a proposed food and lifestyle platform combining location-based discovery, verified offers and loyalty benefits, budget-first AI meal planning, chef-curated recipes, personal recipe libraries and guided cooking.

## Project status

Architecture and product planning only. No production application, provider integration, database migration, deployment, live price feed or merchant partnership is implied by this repository.

## Engineering specifications

| Document | Purpose |
| --- | --- |
| [Product requirements](docs/product-requirements.md) | User journeys, screens, business rules and acceptance criteria |
| [System architecture](docs/architecture.md) | Components, boundaries, AI and calculation engines, offline behavior and infrastructure |
| [Data model and API contracts](docs/data-api.md) | Domain entities, invariants, API surface, state machines and events |
| [Security, reliability and testing](docs/security-quality.md) | Privacy, food safety, abuse prevention, operational targets and verification |
| [Delivery roadmap](docs/delivery-roadmap.md) | Prioritized implementation backlog, dependencies and release gates |

These documents propose a Philippines-first pilot with localization and international expansion built into the design. All numeric targets, technology candidates, commercial terms and provider choices are proposals subject to validation. The name Kucino is the working product name; legal clearance remains open.

## Core principles

- AI proposes; deterministic software calculates; authoritative sources verify.
- A recipe view or bookmark is not a completed cooking event.
- Keep original chef recipes distinct from personal adaptations.
- Protect personal location, dietary information and reward ledgers by design.
- Show provenance, uncertainty and freshness for prices, nutrition, offers and content.
- Build a modular monolith first; split services only when measured needs warrant it.
- No production integration until its contractual, regulatory and security gates are met.
