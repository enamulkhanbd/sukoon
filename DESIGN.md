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

## 2. Theme System (3 Themes × Light/Dark)

Defined in `src/index.css` via `[data-theme="paper" | "olive" | "sky"]` and dark mode variants. **Always use CSS variables, never hardcoded hex colors.**

| Token | Role |
| --- | --- |
| `--bg-page` | Main open canvas background |
| `--bg-surface` | Soft secondary surface (inputs, secondary pills, sheet list groups) |
| `--bg-elevated` | Modals, bottom sheets, active toggle thumb |
| `--border-subtle` | Hairline dividers & input borders |
| `--text-primary` | Primary headings & body |
| `--text-secondary` | Supporting copy & secondary labels |
| `--text-muted` | Metadata, hints, rakat counts, dates |
| `--accent` / `--accent-soft` / `--accent-text` | Primary actions, active tabs, progress bars, positive badges |
| `--gold` / `--gold-soft` | Streaks (`টানা X দিন`), subtle highlights |
| `--danger` / `--danger-soft` | Destructive actions (Delete/Reset) & major sin warnings |

### Known Tailwind v4 Pitfall
- **NEVER use `divide-y` with inline `style={{ borderColor: 'var(--border-subtle)' }}`** — `divide-y` colors children using `currentColor` (dark text), producing harsh black lines. Use explicit child `borderTop` or `<div className="h-px mx-4" style={{ backgroundColor: 'var(--border-subtle)' }} />`.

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

Reuse existing primitives from `src/components/NavigationChrome.tsx` and `src/components/ToastProvider.tsx`:

- **`TopBar`:** Full-page sub-views (`/qaza`, `/tazkiyah`, `/settings`, `/ramadan`). Uses `title`, `onBack`, and `rightActions` (NOT `right`).
- **`UnderlineTabs`:** Section switcher inside main tabs (e.g., `RoutinesView`).
- **`useBottomSheet(open, onClose)`:** Native drag-to-dismiss bottom sheets. Always bind `ref={sheet.panelRef}`, `transform: sheet.panelTransform`, and `{...sheet.dragHandleProps}` on the header.
- **Progress Bars:** Ultra-slim `h-[3px] rounded-full` with track `color-mix(in srgb, var(--text-primary) 10%, transparent)` and fill `var(--accent)`.
- **Undo & Safety UX:**
  - Any 1-tap logging or decrement action MUST fire a 5-second Undo toast via `toast.showToast(msg, { variant: 'success', durationMs: 5000, action: { label: 'ফিরিয়ে আনুন', onClick } })`.
  - Keep a quiet inline Undo (`RotateCcw`) option for same-day items so users can recover even after a toast dismisses.
  - Destructive actions (delete/reset) MUST open a clear Bangla confirmation dialog before mutating data.
