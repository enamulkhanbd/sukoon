# Sukoon Design System (`DESIGN.md`)

Sukoon's visual identity is **calm, editorial, paper-inspired, and distraction-free** — designed for daily Quran, Dua, and Ibadah reflection without visual noise.

---

## 1. Core Aesthetic: Plain Open Editorial (Zero Heavy Cards)

- **No Card Clutter:** Do NOT wrap content sections, stat blocks, or list items in bordered cards (`border rounded-2xl` / `rounded-3xl`). Let content breathe directly on `--bg-page`.
- **Hierarchy via Typography & Hairlines:**
  - Separate sections with generous vertical spacing (`space-y-5` / `space-y-6`) and subtle top hairlines:
    ```tsx
    style={{ borderTop: '1px solid color-mix(in srgb, var(--border-subtle) 65%, transparent)' }}
    ```
  - Separate list items with subtle `borderTop` hairlines (`55%–65%` mix of `--border-subtle`).
- **When Surfaces ARE Allowed:**
  - Bottom sheets / modals (`--bg-elevated`, `rounded-t-3xl sm:rounded-3xl`, `useBottomSheet` hook)
  - Pill buttons & segmented toggles (`rounded-full` / `rounded-xl` with `--bg-surface` or `--accent-soft`)
  - Form inputs (`--bg-surface` with `1px solid var(--border-subtle)`)
  - Glass navigation chrome (`BottomNav`, `TopBar`, `ToastProvider` via `.sukoon-glass-pill`)

---

## 2. Tokenized Theme System (`src/styles/tokens.css` + `src/index.css`)

Sukoon uses a 3-tier token architecture across 3 themes (`paper`, `olive`, `sky`) × Light/Dark modes. **Always use Tailwind v4 token utilities (`@theme inline` in `src/styles/tokens.css`) or CSS variables — never hardcoded hex colors.**

| CSS Variable | Tailwind v4 Utility | Role |
| --- | --- | --- |
| `--bg-page` | `bg-page` | Main open canvas background |
| `--bg-surface` | `bg-surface` | Soft secondary surface (inputs, secondary pills, sheet groups) |
| `--bg-elevated` | `bg-elevated` | Modals, bottom sheets, active toggle thumb |
| `--border-subtle` | `border-subtle` / `bg-subtle` | Hairline dividers & input borders |
| `--text-primary` | `text-primary` | Primary headings & body |
| `--text-secondary` | `text-secondary` | Supporting copy & secondary labels |
| `--text-muted` | `text-muted` | Metadata, hints, rakat counts, dates |
| `--accent` / `--accent-soft` / `--accent-text` | `bg-accent` / `bg-accent-soft` / `text-accent` / `text-accent-text` | Primary actions, active tabs, progress bars, positive badges |
| `--gold` / `--gold-soft` | `bg-gold` / `bg-gold-soft` / `text-gold` | Streaks (`টানা X দিন`), subtle highlights |
| `--danger` / `--danger-soft` | `bg-danger` / `bg-danger-soft` / `text-danger` | Destructive actions (Delete/Reset) & major sin warnings |

### Hairline & Semantic Helpers (`src/styles/tokens.css`)
- `.sukoon-divider-top`: `1px solid var(--divider-hairline)` (section top divider)
- `.sukoon-divider-soft-top`: `1px solid var(--divider-soft)` (list row top divider)
- `.sukoon-hairline`: `1px` full-width divider line (`bg` = `--border-subtle`)
- **NEVER use `divide-y` with inline `style={{ borderColor: 'var(--border-subtle)' }}`** — use `sukoon-divider-soft-top`, `sukoon-hairline`, or `ListRow` (`divided`).

---

## 3. Typography & Localization

- **Language:** Natural, polite Bangla across all UI labels, headings, and empty states.
- **Digits:** Always format displayed numbers with `toBanglaDigits()` (`src/utils/formatters.ts`) and add `tabular-nums` on counters/stats so numbers never jitter.
- **Arabic Script:** Use `dir="rtl"` and `.font-indopak` with `normalizeIndoPakText()` where appropriate.
- **Scale:**
  - Section headers: `text-sm font-semibold`
  - List item titles: `text-[15px] font-semibold` or `text-sm font-medium`
  - Supporting copy / hints: `text-xs` / `text-[11px]`
  - Micro badges: `text-[10px] font-semibold`

---

## 4. Standard UI Primitives

Reuse existing primitives from `src/components/ui/`, `src/components/NavigationChrome.tsx`, and `src/components/ToastProvider.tsx`:

### Editorial Primitives (`src/components/ui/index.ts`)
- **`<Button variant="primary|soft|subtle|outline|ghost|danger|danger-soft" size="sm|md|lg" shape="pill|rounded|compact" fullWidth />`:** Universal action button with guaranteed mobile touch targets (`min-h-[40–46px]` on `< 640px`, compact at `sm:`).
- **`<PillButton variant="primary|soft|subtle|danger" size="sm|md" />`:** Convenience wrapper over `Button` (`shape="pill"`).
- **`<IconButton label variant="surface|tint|accent|soft|elevated|ghost" size="sm|md|lg" active />`:** Circular icon button with required accessible `label` and `36–40px` mobile touch target.
- **`<SegmentedControl options value onChange size="sm|md" surface="tint|surface" />`:** Equal-width 2–5 option segmented button bar (`min-h-[40–44px]` on mobile).
- **`<Badge variant="accent|gold|danger|surface" size="sm|md" />`:** Quiet editorial status/metadata pill (`>= 12px` on mobile).
- **`<Chip selected size="sm|md" surface="elevated|surface|tint" bordered />`:** Interactive filter/tag/preset pill (`min-h-[38–40px]` on mobile, built-in `aria-pressed`).
- **`<Input />` & `<Textarea arabic />`:** Mobile-safe form controls (`text-base` / `16px` on `< 640px` to prevent iOS Safari auto-zoom, compact on `sm:`), with optional `label`, `hint`, and `error`.
- **`<ConfirmDialog open title description confirmLabel variant="danger|primary" busy onConfirm onCancel />`:** Standardized confirmation/destructive modal with Escape/backdrop dismissal and `lg` buttons.
- **`<EmptyState icon title description action compact />`:** Calm editorial empty/error state with centered icon badge and optional CTA.
- **`<Accordion title subtitle badge icon open onToggle divided variant="editorial|boxed" />`:** Accessible collapsible disclosure (`min-h-[46–48px]` mobile header).
- **`<Callout variant="accent|gold|danger|surface" icon title bordered />`:** Inline editorial notice, hint, summary, or error callout.
- **`<CheckToggle checked onChange ariaLabel size="sm|md" />`:** Circular checklist toggle with `40×40px` mobile hit area.
- **`<Surface variant="elevated|surface" bordered padding="none|sm|md" onClick ariaLabel />`:** Approved focal surface (`rounded-2xl`) — use sparingly for focal summary blocks, never for generic list rows.
- **`<Stepper value min max onChange decrementLabel incrementLabel />`:** Mobile-accessible numeric `-` / Bangla count / `+` stepper.
- **`<Divider variant="section|row|solid|vertical" />`:** Token-safe hairline divider (prefer over `divide-y` with inline `borderColor`).
- **`<Section title badge rightAction divided />`:** Plain editorial section with optional top hairline divider (`sukoon-divider-top`).
- **`<ListRow leading title subtitle trailing divided danger onClick />`:** Hairline-separated plain row (zero outer card box).
- **`<ProgressBar value={0..100} />`:** Unified `3px` slim progress bar (`--progress-height`, `--progress-track`, `bg-accent`).
- **`<Switch checked onChange ariaLabel />`:** Accessible token-aware toggle switch (`44px` mobile tap zone).
- **`<BottomSheet open onClose title subtitle icon footer />`:** Standardized wrapper over `useBottomSheet` with drag handle, scrollable body, and sticky footer.

### Navigation & Feedback Chrome
- **`TopBar`:** Full-page sub-views (`/qaza`, `/tazkiyah`, `/settings`, `/ramadan`). Uses `title`, `onBack`, and `rightActions` (NOT `right`).
- **`UnderlineTabs`:** Section switcher inside main tabs (e.g., `RoutinesView`).
- **Undo & Safety UX:**
  - Any 1-tap logging or decrement action MUST fire a 5-second Undo toast via `toast.showToast(msg, { variant: 'success', durationMs: 5000, action: { label: 'ফিরিয়ে আনুন', onClick } })`.
  - Keep a quiet inline Undo (`RotateCcw`) option for same-day items so users can recover even after a toast dismisses.
  - Destructive actions (delete/reset) MUST open a clear Bangla confirmation dialog before mutating data.
