# TripzSearch Design Language Guide
_Last updated: 2026-03-27_

This guide captures the design language used in the uploaded Trip Detail and Search Results React components so an AI IDE can generate new UI that feels visually consistent across the TripzSearch app.

## 1) Design intent

TripzSearch uses a **clean travel-product UI** with:
- light backgrounds
- soft borders instead of heavy shadows
- rounded surfaces everywhere
- compact but readable information density
- strong booking CTA hierarchy
- travel cues through SVG / imagery, chips, and icon-led metadata
- mobile-first composition with sticky controls and bottom booking bars

The UI should feel:
- trustworthy
- modern
- compact
- mobile-native
- booking-focused
- editorial but not luxurious / flashy

## 2) Source of truth

This guide is derived from:
- `tripz_search_trip_detail_page_react_shadcn_ui.jsx`
- `tripz_search_mobile_search_results_react_shadcn_ui (3).jsx`

## 3) Tech stack assumptions

### Framework
- React
- Next.js App Router friendly

### Component system
- `shadcn/ui` components are used for:
  - Card
  - Button
  - Badge
  - Separator
  - ScrollArea
  - Accordion
  - Sheet
  - Select
  - Avatar
  - Input
  - Slider
  - Toggle
  - Skeleton
  - Label

### Icons
- `lucide-react`

### Charts
- `recharts` appears in later destination/trip page variants and is acceptable for analytics / history panels.

## 4) Version guidance

### shadcn/ui version
The exact shadcn/ui version is **not specified in the uploaded code**.  
For implementation consistency, use:
- latest stable `shadcn/ui`
- latest stable Radix-compatible setup
- Tailwind CSS v3 or v4 depending on your app, but preserve utility semantics

### Other library versions
The uploaded files do **not pin versions**.  
Recommended practical baseline:
- Next.js 14+ or 15+
- React 18+
- lucide-react latest stable
- recharts latest stable if charts are needed

## 5) Typography

### Font family
The uploaded code does **not define a font family**.  
So the design language should treat the font as:

- **Primary font:** app default sans-serif
- Recommended practical choice: **Inter**
- Acceptable alternatives: **Satoshi**, **Geist**, **Manrope**
- Avoid decorative or overly geometric fonts

### Font behavior
Use:
- medium / semibold for titles
- regular / medium for metadata
- small text sizes for helper info
- strong numeric emphasis for price

### Type scale used in the design

#### Page titles
- mobile page title: `text-[17px] font-semibold`
- section titles: `text-base font-semibold`
- card titles: `text-sm` to `text-base font-semibold`

#### Body
- primary body: `text-sm`
- long-form body: `text-sm leading-relaxed text-gray-700`

#### Metadata
- helper/meta text: `text-xs text-gray-500` or `text-gray-600`
- chip text: `text-xs` or `text-[11px]`

#### Price
- price emphasis:
  - `text-lg font-semibold`
  - or `text-2xl font-semibold`
- use brand red for primary price value

## 6) Color system

### Brand tokens
Use these exact brand tokens from the uploaded code:

```ts
const BRAND = {
  primary: "#c9372c",
  secondary: "#0B6BCB",
  white: "#ffffff",
} as const;
```

### Semantic usage

#### Primary red `#c9372c`
Use for:
- price emphasis
- savings emphasis when not using green
- rare high-importance travel commerce accents

Do not use for:
- primary CTA backgrounds
- large backgrounds
- generic links

#### Secondary blue `#0B6BCB`
Use for:
- primary CTA button background
- key interactive accents
- verified-state icon accents
- chart highlights
- selected filter chips / toggles

This is the main **action color**.

#### White `#ffffff`
Use for:
- cards
- sheets
- dialog / overlay surfaces
- badges layered over imagery
- sticky bars

### Neutrals
The code heavily uses Tailwind gray scale:
- `text-gray-900` for primary text
- `text-gray-700` for readable body copy
- `text-gray-600` for metadata / icons
- `text-gray-500` for support text
- `text-gray-400` for lower-priority text
- `border-gray-200` for standard borders
- `bg-gray-100` for low-emphasis pills / badges

### Status colors
Use:
- green for rating / positive utility states
  - `bg-green-50`
  - `text-green-700`
  - `text-green-600`
- red for exclusions / negative marks
  - `text-red-500`

## 7) Surface language

### Border-first UI
This design language prefers:
- thin visible borders
- subtle shadows
- white surfaces
- rounded corners

Use:
- `border`
- `border-gray-200`
- `shadow-sm` only where needed

Avoid:
- deep shadows
- dark cards
- glossy gradients on buttons
- glassmorphism except light sticky backdrop blur

### Radius system
Use rounded corners aggressively:

- page modules: `rounded-2xl`
- hero / large surfaces: `rounded-2xl` to `rounded-3xl`
- buttons: `rounded-full` or `rounded-xl`
- small content chips: `rounded-full`
- image thumbs: `rounded-xl`

### Padding rhythm
Most modules use:
- cards: `p-3` or `p-4`
- sticky headers: `px-3 py-3`
- sections: `px-3 py-4`
- compact chips: `px-2 py-0.5` or `px-3 py-1`

## 8) Buttons

### Primary CTA
Use the **secondary blue** as button background.

Example:
```tsx
<Button className="rounded-full" style={{ backgroundColor: BRAND.secondary }}>
  Check availability
</Button>
```

or

```tsx
<Button className="rounded-xl" style={{ backgroundColor: BRAND.secondary }}>
  Check availability
</Button>
```

### Button hierarchy

#### Primary button
- blue background
- white text
- rounded-full or rounded-xl
- medium height
- used for:
  - Check availability
  - View details
  - Apply filters
  - Reserve

#### Secondary button
- `variant="outline"`
- white background
- gray border
- rounded-full or rounded-xl
- used for:
  - Ask a question
  - View photos
  - Reset
  - Visit operator

#### Tertiary / ghost
- `variant="ghost"`
- low emphasis
- used in compact control rows, clear text actions, back-to-top

### Button sizing guidance
- compact icon buttons: `h-9 w-9`
- pill buttons: `rounded-full`
- card CTAs: `h-9 rounded-full px-4`
- section CTAs: `rounded-xl`

## 9) Badges and pills

Badges are a core part of the language.

Use badges for:
- tags
- trip type
- first-timers
- visa assist
- verified state
- quick facts
- filter pills
- price / rating micro summaries

### Badge styling patterns

#### Neutral badge
```tsx
<Badge variant="secondary" className="bg-gray-100 text-gray-800" />
```

#### White overlay badge
```tsx
<Badge variant="secondary" className="bg-white/90 text-gray-800" />
```

#### Verified badge
White translucent container + shield icon.

#### Rating badge
Green background:
- `bg-green-50`
- `text-green-700`

## 10) Iconography

### Icon library
Use only `lucide-react` unless there is a strong reason not to.

### Icon usage
Icons are always:
- small
- supportive
- aligned before text
- gray by default
- blue for verified or emphasized brand semantics

Common sizes:
- `h-3.5 w-3.5`
- `h-4 w-4`
- `h-5 w-5`

### Common icon patterns
Use icons with metadata:
- `MapPin` for location
- `Clock` for duration
- `Calendar` for dates
- `Star` for rating
- `ShieldCheck` for trust / verification
- `Share2` for share action
- `Info` for pace / explanatory facts
- `Users` for group or pickup context

## 11) Layout system

### General layout principles
- mobile-first
- content centered with constrained width
- strong sticky affordances
- cards separated by `Separator`
- dense but not crowded

### Width constraints
Common wrappers:
- mobile page root: `mx-auto w-full max-w-screen-sm bg-white`
- sticky booking bar: `mx-auto max-w-screen-sm`
- desktop / unified pages: `max-w-6xl`

### Section rhythm
Typical section order:
1. sticky top header
2. hero
3. title / rating / price
4. operator row
5. overview
6. quick facts
7. gallery
8. dates / booking
9. itinerary
10. inclusions / exclusions
11. FAQ
12. sticky bottom booking bar

### Sticky patterns
This UI strongly uses sticky affordances:
- sticky top page header
- sticky filter/search bar
- sticky bottom booking bar
- sticky bottom result summary bar
- sticky bottom sheet headers / footers

This is a key design signature.

## 12) Hero treatment

### Trip detail hero
The uploaded trip detail page uses:
- large image hero with `aspect-[16/10]`
- top-right overlay actions
- bottom gradient overlay
- tags at the bottom of image
- verified chip floating top-right

### Alternative hero language
If you do not have photography:
- use SVG scene artwork
- use soft gradients
- keep the same overlay structure
- preserve the same rounded / clipped visual framing

## 13) Cards

### Card behavior
Cards are:
- rounded-2xl
- white
- lightly bordered
- shadow-sm or no shadow
- informational, not ornamental

### Search result card style
There are two card modes in the uploaded designs:

#### Image card
- top image
- tags overlay
- operator verification chip
- meta rows
- price footer
- CTA button on the right

#### Compact side-by-side card
- left SVG thumbnail
- right dense info
- small green rating pill
- price + CTA at the bottom
- better for mobile list density

### Card content hierarchy
1. title
2. operator / reviews row
3. destination row
4. date / duration row
5. pickup or extra meta
6. price row
7. CTA

## 14) Data visualization style

### Ratings
Displayed as:
- green pill
- tiny star row + numeric score

### Price
Displayed with:
- strong red number
- subtle `/ person`
- optional strike-through original price
- optional savings helper text

### Skeleton loading
Use:
- `Skeleton`
- repeated card placeholders
- no spinners for main list states unless needed

## 15) Motion and interaction

### Preferred interaction feel
- calm
- no aggressive animations
- hover scale only on images
- subtle transitions
- smooth scroll for “back to top”

### Examples from uploaded components
- image hover scale: `transition-transform duration-300 hover:scale-105`
- sticky bars with backdrop blur
- bottom sheets for filters and galleries

### Avoid
- springy card motion everywhere
- rotating icon noise
- complex entrance animations
- excessive parallax

## 16) Sheets and overlays

### Bottom sheet pattern
Used for:
- filters
- photo gallery

Style:
- `side="bottom"`
- `rounded-t-3xl`
- sticky header
- sticky footer
- scrollable content area
- white background

### Sheet content structure
- title in sticky header
- main content in `ScrollArea`
- actions in sticky footer with 2-button layout when applicable

## 17) Forms and controls

### Search input
Style:
- rounded-full
- icon on the left
- clear button on the right
- compact
- border, not filled background

### Select
Style:
- rounded-full for toolbar / compact controls
- rounded-xl for form / booking context
- text-xs or text-sm
- always clean, white, bordered

### Toggle / quick chips
Use rounded pill chips with:
- neutral border for inactive
- blue filled state for active

### Slider
Use for:
- price range
- duration range

Always show current values below.

## 18) Information density rules

This design language likes **high information density in a controlled grid**.

### Good density
- 3–5 facts in one glance
- chips for key trip qualifiers
- one CTA per card
- metadata rows kept to one line where possible

### Bad density
- long paragraphs above the fold
- too many buttons in one row
- more than 3 badge types competing at once
- deeply nested cards inside cards

## 19) Responsive behavior

### Mobile rules
- prioritize stacked sections
- sticky top bar
- sticky bottom booking / results bar
- compact pills
- side-by-side list cards for dense results
- sheets instead of large filter sidebars

### Tablet / desktop rules
- keep same visual language
- widen spacing slightly
- introduce sticky sidebars where useful
- keep hero / content hierarchy the same
- do not radically change the component language

## 20) Imagery and illustration rules

The design supports both:
- real trip photography
- simple travel SVG thumbnails / posters

### When to use photography
- trip hero
- gallery strip
- rich editorial destination page

### When to use SVG
- search results listing
- placeholders
- low-bandwidth states
- destination cards
- fallback art

### SVG style guidance
- flat / semi-flat
- minimal shapes
- soft travel motifs
- same brand palette
- no photorealistic gradients
- avoid harsh black outlines

## 21) Accessibility rules

Always preserve:
- readable text contrast
- button text not relying on color only
- alt text on images
- `aria-label` on ratings and icon-only buttons where needed
- focus-visible rings from shadcn defaults
- sticky UI that does not block primary actions

## 22) AI IDE implementation rules

Use these rules when generating new TripzSearch UI:

### Core rules
- Use **shadcn/ui** primitives first.
- Use **Tailwind utility classes**, not ad-hoc CSS files, unless necessary.
- Prefer **white cards + subtle border + rounded-2xl**.
- Use **BRAND.secondary (#0B6BCB)** for primary CTAs.
- Use **BRAND.primary (#c9372c)** for primary price emphasis.
- Use **small helper text in gray-500/600**.
- Use **Badge** for tags instead of custom chip components unless the behavior differs.
- Use **lucide-react** for icons.
- Keep layouts **mobile-first** and **sticky-aware**.
- Avoid heavy box shadows, heavy gradients, and overly decorative effects.

### Typography rules
- Default to **Inter** unless project font is already defined.
- Page title: semibold
- Section title: semibold
- Card title: semibold
- Body copy: regular
- Meta copy: small + muted

### Spacing rules
- Section padding: `px-3 py-4` on mobile
- Card padding: `p-3` or `p-4`
- Gap rhythm: `gap-2`, `gap-3`, `gap-4`
- Use `Separator` to split major stacked sections

### Component rules
- Buttons: rounded-full or rounded-xl
- Sheets: bottom-aligned with rounded-t-3xl
- Search/filter controls: rounded-full
- Hero overlays: white/90 pills and black-to-transparent scrim

## 23) Reusable tokens for implementation

```ts
export const BRAND = {
  primary: "#c9372c",
  secondary: "#0B6BCB",
  white: "#ffffff",
} as const;
```

Suggested semantic extension:

```ts
export const UI_TOKENS = {
  radius: {
    sm: "rounded-lg",
    md: "rounded-xl",
    lg: "rounded-2xl",
    xl: "rounded-3xl",
    pill: "rounded-full",
  },
  text: {
    title: "text-xl md:text-3xl font-semibold text-gray-900",
    section: "text-base md:text-lg font-semibold text-gray-900",
    body: "text-sm md:text-base leading-relaxed text-gray-700",
    meta: "text-xs text-gray-500",
  },
  surface: {
    card: "rounded-2xl border bg-white shadow-sm",
    soft: "rounded-xl border bg-white",
    overlay: "bg-white/90 text-gray-800",
  },
  cta: {
    primary: { backgroundColor: "#0B6BCB" },
    price: { color: "#c9372c" },
  },
} as const;
```

## 24) Example prompt for AI IDE

Use this exact prompt style in your AI IDE:

```md
Build this page in React + Next.js + shadcn/ui using the TripzSearch design language.

Requirements:
- mobile-first
- white surfaces with subtle borders
- rounded-2xl cards, rounded-full controls
- primary CTA color: #0B6BCB
- price emphasis color: #c9372c
- default font: Inter
- use lucide-react icons
- use Badge for tags
- use Separator between major stacked sections
- use sticky top or bottom bars where appropriate
- use compact metadata rows with icons
- avoid heavy shadows and flashy gradients
- use SVG or photo hero depending on available data
- maintain dense but clean booking-oriented layout
```

## 25) Known unknowns

These are **not explicitly defined** in the uploaded files, so treat them as project decisions:

- exact font family
- exact shadcn/ui version
- exact Tailwind version
- exact spacing token system beyond utility class usage
- exact dark mode behavior
- exact animation library usage

## 26) Recommended defaults for production

Use these defaults unless the main app already defines something else:
- Font: **Inter**
- shadcn/ui: latest stable
- Tailwind: current project version
- Icons: lucide-react
- Charts: recharts when needed
- Images: `next/image` in Next.js production pages
- Routing: Next.js App Router
- Color mode: light-first

## 27) Final summary

The TripzSearch UI language is:

**mobile-first, rounded, border-led, booking-focused, trust-heavy, SVG-friendly, and compact.**

It should always feel:
- easy to scan
- credible
- modern
- softly branded
- practical for travel discovery and booking handoff