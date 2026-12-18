# Design system and aesthetics

Brand: Basalt Black #1C1B1A, Limestone White #F2EFE9, Slate Grey #6B6560, Seam Blue #2C4A5E, Ochre Gold #C08A34 (call-to-action buttons only), line #D9D4CB, ok #2F6B4F, bad #A3392F. Fonts: Space Grotesk (display), Inter (body), IBM Plex Mono (numbers and references). Tokens: `scaffold/packages/design-tokens`.

Feel: an app, not a catalogue. A Pinterest-style masonry feed of cards; no dedicated product pages (owner decision): each card has "Specs and details" opening a sheet. Mobile first; bottom navigation (Feed, Projects, Cart, Rewards, You) under 760 px; cart total strip above it; assistant is a round chat bubble; sheets slide over the feed.

Rules: monthly price shown first on cards; plain language; one primary action per screen; ochre for the main call to action only; 44 px touch targets; WCAG 2.2 AA; reduced motion respected; text-only cards when no image (no placeholders); money in `R12 345.00` style with a space as thousands separator; three languages (English, isiZulu, Afrikaans).

Reference screens: `design/wireframes/` (11 storefront, 9 console). The prototypes are the visual and behavioural reference; production must match them at 390 px and 1280 px.
