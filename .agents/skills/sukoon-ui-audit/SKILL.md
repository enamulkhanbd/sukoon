---
name: sukoon-ui-audit
description: >-
  Audits Sukoon React components for plain open editorial consistency, theme token
  usage across Paper/Olive/Sky light & dark modes, Bangla formatting, mobile spacing,
  and Undo/confirmation UX. Use when reviewing UI changes or fixing visual heaviness.
---

# Sukoon UI Audit Checklist

Inspect target components in `src/components/` against `DESIGN.md`:

1. **Zero Card Bloat Check:**
   - Flag any non-modal `rounded-2xl border` or `rounded-3xl border` wrapping sections or list rows.
   - Replace with open canvas spacing + `1px solid color-mix(in srgb, var(--border-subtle) 65%, transparent)` hairlines.
2. **Tailwind v4 `divide-y` Trap Check:**
   - Search for `divide-y` in modified components. Ensure no parent uses `divide-y` with an inline `borderColor`; replace with explicit child `borderTop` or `<div className="h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />`.
3. **Theme & Contrast Check:**
   - Search for hardcoded colors (`bg-white`, `text-gray-`, `border-slate-`, `#...`). Replace with CSS variables from `src/index.css` (except switch thumbs or white text on `--danger`).
4. **Navigation Chrome Check:**
   - Verify `TopBar` uses `rightActions` (not `right`), `useBottomSheet` uses `sheet.panelTransform` and `{...sheet.dragHandleProps}`, and progress bars use `h-[3px]`.
5. **Bangla & Recovery UX Check:**
   - Verify all displayed numbers use `toBanglaDigits()` + `tabular-nums`.
   - Verify 1-tap logging actions provide both an Undo toast (`action`) and an inline recovery path.
   - Verify destructive actions require a clear Bangla confirmation dialog.
6. **Type Check:**
   - Run `npx tsc -b` after any UI fixes.
