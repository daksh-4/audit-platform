# Design System

Source of truth for visual language in Open Clinical Audit. Future design reviews calibrate against this doc. Tokens live in `src/app/globals.css`.

## Principles

- Clinical, not SaaS. Sober, readable, professional. No emoji in chrome, no decorative gradients, no "empower" copy.
- Patient-first on mobile. The respond flow is built for 375-430px viewports. Admin tools are desktop-first.
- Legibility over density. 16px body minimum, 4.5:1 contrast floor, 44px touch targets.
- One strong primary. Teal-700 is the only accent. No rainbow charts, no stylized hero art.

## Color

Defined in `:root` in `globals.css` as oklch() values. Reference via shadcn's semantic classes (`bg-primary`, `text-destructive`) or arbitrary values (`text-[var(--success)]`).

| Token | Approx hex | Role |
|---|---|---|
| `--background` | `#F8FAFC` | Page bg |
| `--card` / `--popover` | `#FFFFFF` | Elevated surface |
| `--foreground` | `#0F172A` | Primary text |
| `--muted-foreground` | `#475569` | Secondary text, metadata |
| `--border` / `--input` | `#E2E8F0` | Dividers, input borders |
| `--primary` / `--accent` / `--ring` | `#0F766E` (teal-700) | Primary action, focus ring |
| `--primary-foreground` | `#FAFAFA` | Text on primary |
| `--destructive` | `#B91C1C` | Errors, required asterisk |
| `--success` | `#15803D` | Submit confirmation checkmark |
| `--warn` | `#B45309` | Session-expired banner |

No dark mode in MVP. Clinical usage is bright iPad/desktop. The `.dark` block in `globals.css` is inherited from shadcn but unused.

## Typography

One family: **Geist Sans** via `next/font` (already wired in `layout.tsx`). Geist Mono for IDs and timestamps.

| Scale | Size / line-height | Weight | Use |
|---|---|---|---|
| Display | 28 / 1.2 | 600 | Thank-you screen |
| H1 | 22 / 1.3 | 600 | Audit title, page titles |
| H2 | 18 / 1.4 | 600 | Question text |
| Body | 16 / 1.5 | 400 | Option labels, paragraphs |
| Caption | 14 / 1.4 | 400 | "Question 3 of 8", helper text |
| Label | 13 / 1.4 | 500 | Form labels, badges |
| Mono | 14 | 500 | Reference IDs, timestamps |

Never use extrabold. `font-semibold` (600) is the heaviest weight.

## Spacing & Radii

- Spacing scale: Tailwind default — 2 / 4 / 6 / 8 / 12 / 16 / 24 / 32 / 48px.
- Radii: `rounded-sm` 4px (inputs), `rounded-lg` 8px (cards), `rounded-full` (pills, progress bars).
- Touch targets: 44px minimum on anything interactive. Radio/checkbox rows are clickable across the full row, not just the 16px circle.

## Motion

- Default transition: 150ms ease-out.
- Page-level transitions: 220ms.
- Question-to-question: old question fades out + new question slides in from the right +16px, 180ms ease-out. Progress bar width animates in sync.
- Respect `prefers-reduced-motion: reduce` — fall back to cross-fade only.

## Accessibility

- Every form field has a visible `<Label>`. Placeholder-as-label is forbidden.
- Focus ring: 2px `--ring` (teal-700) with 2px offset, visible on keyboard tab.
- Error messaging: inline text + icon, never color-only. Wire `aria-describedby` to the error node.
- `role="progressbar"` with `aria-valuenow` / `aria-valuemax` on the patient progress bar.
- Toasts: `role="status"` (polite) for success, `role="alert"` for errors.
- Page `<title>` reflects context, e.g. "Q3 of 8 - Appendicectomy follow-up".
- Keyboard: Enter on a radio selects, Enter in the form advances Next (except in `<Textarea>`), Cmd/Ctrl+S saves in the builder.
- Contrast: every text-on-background pair >= 4.5:1 body, 3:1 large text.

## Copy

- Verbs on buttons: Save, Publish, Copy link, Export CSV, Start a new response. Never "Click here" or "Submit form".
- Error copy structure: what happened, what's preserved, what to do. Example: "We couldn't save your audit. Your draft is kept on this device. Try again in a moment."
- No happy talk. No "Welcome to Open Clinical Audit", no "Unlock the power of ...", no marketing verbs.
- Question text is the researcher's wording, verbatim. Never paraphrase.
- Generic login failure copy: "Wrong email or password." Never "email not found" (user enumeration).

## Responsive breakpoints

- `/audit/[id]/respond`: mobile-first, 375-430px primary. At >=768px, wrap form in a 560px centered column with more whitespace. Do NOT re-flow to a desktop layout.
- `/builder/[id]`: desktop-primary (1024+). Below 1024, show read-only preview + banner: "Use a larger screen to edit this audit."
- `/builder/[id]/responses`: desktop-primary. On mobile, collapse table to card list (one response per card, tap to expand).
- `/login`, `/signup`: responsive, shadcn card centered, max-width 420px.

## Components (shadcn baseline)

shadcn/ui v4 components are the baseline. When extending, preserve their ARIA wiring and focus behaviors. Don't recreate primitives already in `src/components/ui/`.

## What's out

- No dark mode.
- No decorative blobs, gradients, or illustrations.
- No icons-in-circles.
- No 3-column feature grids on landing.
- No emoji in chrome. Emoji in patient responses is fine (UTF-8 CSV BOM included).
