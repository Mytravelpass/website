# Typography and alignment audit, 17 December 2026

Method: the public build was served locally and opened in a real browser (Playwright, Chromium). Every visible text element was measured (computed size, weight, line height) on 40 routes at 1440px and 390px, about 12,000 measurements before and again after. Screenshots were compared page by page, fixes made, and the measurements repeated.

## Pages inspected (40 routes, desktop and phone)
Home, Flights, Hotels (search and results), Make Your Tour (start and builder), Insurance, Travel Requirements, Help Centre, Legal index and three legal pages, Visa (visit, student, immigration), a visa detail page and its application form, Excursions, Things to Do, Getting Around, Transport, Tickets, Attractions, Cruises, Events, Car Rental, Airport Transfers, Buses, International Bus, Rail, Ferry, eSIM, News, Careers and a role, Partner With Us and a category, Login and Account.

## What the measurements found (before)
- 1,599 text elements under 14px at desktop (943 under 13px); 1,607 on phones. Menu 12.5px, form labels 13.5px, footer headings and notice 12.5px, plan prices and notes 13.5px, country codes and tags 12px, visa fact labels 12.5px, phone tab bar 11px, preview banner 12.5px.
- 1,797 elements at fractional sizes (12.5, 13.5, 14.5, 15.5, 16.5, 17.5px), 27 distinct sizes in use.
- Equivalent headings differed: card headings 17, 18, 19, 20 or 21px; sub-section headings 18, 20 or 25px; page sub-titles 25 or 30px.
- The second line under a city (country name) was small, widely letter-spaced text that did not line up with its title.
- Visa facts and immigration rows: small label and larger value sat at different baselines.
- Insurance: plan title and price started at different heights; "Period of cover" sat 2px right of the fields above it.
- File pickers (Choose File) used the browser's default font.
- Two-line headings had 1.25 to 1.3 line height and touched.

## What was changed (all in `app/css/styles.css`; the last block is the shared scale, and the sizes held in older rules were changed at their source)
Scale: page title 56/34 (unchanged) · section heading 28/24 · sub-heading 22/20 · card heading 20/18 · body 16 · description 15 · label 14 · badge 13.

| Element | Before | After |
|---|---|---|
| Top menu (desktop and tablet) | 12.5 / 13 | 14 |
| Form labels | 13.5 | 14, weight 600 |
| Footer column headings | 12.5 | 14 |
| Footer notice | 12.5 | 14 |
| Preview banner | 12.5 | 14 |
| Plan price notes, plan footers, "from" labels | 13.5 | 14 |
| Visa fact labels, immigration row labels | 12.5 | 14 |
| Tags (Mandatory, programme type, role type) | 12 to 12.5 | 14 |
| Country codes | 12 | 13 |
| Second lines and descriptions | 14.5 | 15 |
| Checklists, segmented controls, links with arrows | 15.5 | 16 |
| Card headings (h3, h4) | 17 to 21 | 20 (18 on phones), line height 1.4 |
| Visa product title under the country | 20 | 18, weight 600 |
| Sub-section headings (help, legal, card h2) | 18 to 25 | 22 (20 on phones) |
| Page sub-titles (visa, careers, partners, requirements) | 25 to 30 | 28 (24 on phones) |
| Phone tab bar | 11 | 12 |
| File picker | browser default | site font, 15, square button |

## Alignment corrected
- Plan title and price share a top edge (insurance).
- Label and value rows share a baseline (immigration facts).
- "Period of cover" and "Duration of stay" start on the same edge as the fields above them.
- The country line under a city or the visa product line is no longer tracked and sits under its title as a normal description.
- Two-line headings keep room between lines; the careers form note is left aligned with its form.

## Mobile
Same scale with smaller heading sizes (section 24, sub 20, card 18). No horizontal scroll at 360, 390, 820, 1100 or 1440. The preview banner now wraps to three lines at 390px because its text is 14px; the phone tab bar stays at 12px because seven labels must fit one row.

## Results (after)
| | 1440px | 390px |
|---|---|---|
| Elements under 14px | 1,599 to 252 | 1,607 to 524 |
| Elements under 13px | 943 to 0 | 957 to 280 |
| Fractional sizes | 1,797 to 0 | 1,534 to 0 |
| Distinct sizes | 27 to 18 | 27 to 17 |

What is left under 14px: country-code badges (13px, two letters in a fixed box), numbered step circles (13px), and the phone tab bar (12px, 280 elements at 390px).

Automated checks after the changes: layout at 390, 820 and 1440 clean; fit clean at 360, 390, 820, 1100 and 1440; contrast reports nothing below the limit; icons clean; type reports only the tab bar, a "‹" back glyph, and "centred two-line" flags on single-line buttons (checked by eye: false positives). `modes.js` and `align.js` print nothing.

## Screenshots
Before and after pairs are in `docs/typography-audit/` (desktop: visa detail, insurance, immigration, hotels, partners; phone: home, visa, eSIM, flights, help).

## Remaining issues and pages not verified
- Pages needing a signed-in user (My Bookings, payment, Admin) are removed from the public site and were not rendered; the same shared styles apply to them but they were not inspected. The phone apps were not inspected.
- Photographs and fonts load from outside hosts that this environment cannot reach, so local renders use the illustrations and the system fallback for photo placeholders; Inter itself was available in the render.
- Home hero (80px) and panel headings (56px) are deliberately larger than the 36 to 44px starting range because they are the established Apple-style headlines; section pages use 56/34.
- A 3-line preview banner on phones is heavier than before. Shortening the sentence would fix it and is the owner's call.
- The live site was not re-inspected after publishing at the time of writing; do that after the merge.
