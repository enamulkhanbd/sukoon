# Sukoon UI & Design Consistency Rules

Apply these rules whenever creating or editing React components in `src/components/`:

1. **Follow `DESIGN.md` (Plain Open Editorial):**
   - Do not wrap sections, welcome states, stats, or list rows in bordered card boxes (`rounded-2xl border` / `rounded-3xl border`).
   - Use open canvas spacing (`space-y-5` / `space-y-6`) and subtle hairline dividers (`1px solid color-mix(in srgb, var(--border-subtle) 65%, transparent)`).
2. **Token Utilities & Primitives First:**
   - Prefer Tailwind v4 `@theme inline` token utilities from `src/styles/tokens.css` (`bg-page`, `bg-surface`, `bg-elevated`, `border-subtle`, `text-primary`, `text-secondary`, `text-muted`, `bg-accent`, `bg-accent-soft`, `text-accent`, `text-accent-text`, `bg-gold-soft`, `text-gold`, `bg-danger`, `text-danger`, `sukoon-divider-top`, `sukoon-divider-soft-top`, `sukoon-hairline`) over verbose inline `style={{ ... }}`.
   - Reuse `Section`, `ListRow`, `ProgressBar`, `PillButton`, `Switch`, and `BottomSheet` from `src/components/ui`.
   - Never use `divide-y` with an inline `borderColor`.
3. **Standard Chrome & Motion:**
   - Use `TopBar` (`rightActions` prop), `UnderlineTabs`, and `useBottomSheet` (`sheet.panelTransform` + `{...sheet.dragHandleProps}`) from `src/components/NavigationChrome.tsx`.
   - Use `h-[3px]` slim progress bars.
4. **Bangla & Error Recovery:**
   - Format all displayed numbers with `toBanglaDigits()` and `tabular-nums`.
   - Use `ToastProvider` with `action: { label: 'ফিরিয়ে আনুন', onClick }` for 1-tap logging actions, plus a clear confirmation modal for destructive actions.
   - Keep `HomeView` calm and read-only for tracking summaries — put interactive workflows in their dedicated tab or route.
