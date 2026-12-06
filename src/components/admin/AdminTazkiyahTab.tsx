import { useCallback, useMemo, useState } from 'react';
import {
  ChevronRight,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  TAZKIYAH_ALL_ITEMS as STATIC_TAZKIYAH_ALL_ITEMS,
  TAZKIYAH_CATEGORY_MAP,
  TAZKIYAH_SIN_CATEGORIES,
  TAZKIYAH_VIRTUE_CATEGORIES,
  type TazkiyahSection,
} from '../../data/tazkiyahGuide';
import { isBuiltInTazkiyahId } from '../../services/catalogSnapshot';
import {
  adminDeleteOrHideTazkiyahItem,
  adminPublishTazkiyahItem,
  adminRevertBuiltInTazkiyahItem,
} from '../../services/cmsSync';
import { useTazkiyahCatalog } from '../../services/contentCatalog';
import { normalizeIndoPakText, toBanglaDigits } from '../../utils/formatters';
import { useToast } from '../ToastProvider';
import {
  StudioBadge,
  StudioButton,
  StudioConfirmDialog,
  StudioDropdown,
  StudioEditorHeader,
  StudioEditorSheet,
  StudioEmptyState,
  StudioField,
  StudioInput,
  StudioSection,
  StudioTextarea,
  useKeyboardSave,
} from './StudioUI';

type SectionFilter = 'all' | 'virtues' | 'sins' | 'remote' | 'hidden';

interface TazkiyahDraft {
  id: string;
  isNew: boolean;
  section: TazkiyahSection;
  categoryId: string;
  order: number;
  arabic: string;
  textBangla: string;
}

export function AdminTazkiyahTab() {
  const toast = useToast();
  const { items, remoteMap } = useTazkiyahCatalog();

  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<TazkiyahDraft | null>(null);
  const [baselineHash, setBaselineHash] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const allRows = useMemo(() => {
    const seen = new Set<string>();
    const rows: Array<{
      id: string;
      section: TazkiyahSection;
      categoryId: string;
      order: number;
      arabic?: string;
      textBangla: string;
      source: 'builtin' | 'override' | 'remote';
      hidden: boolean;
    }> = [];

    for (const item of items) {
      seen.add(item.id);
      rows.push({
        id: item.id,
        section: item.section,
        categoryId: item.categoryId,
        order: item.order,
        arabic: item.arabic,
        textBangla: item.textBangla,
        source: item.source,
        hidden: false,
      });
    }

    for (const st of STATIC_TAZKIYAH_ALL_ITEMS) {
      if (remoteMap[st.id]?.deleted && !seen.has(st.id)) {
        seen.add(st.id);
        rows.push({
          id: st.id,
          section: st.section,
          categoryId: st.categoryId,
          order: st.order,
          arabic: st.arabic,
          textBangla: st.textBangla,
          source: 'override',
          hidden: true,
        });
      }
    }

    return rows;
  }, [items, remoteMap]);

  const categoryFilterOptions = useMemo(() => {
    const cats =
      sectionFilter === 'virtues'
        ? TAZKIYAH_VIRTUE_CATEGORIES
        : sectionFilter === 'sins'
          ? TAZKIYAH_SIN_CATEGORIES
          : [...TAZKIYAH_VIRTUE_CATEGORIES, ...TAZKIYAH_SIN_CATEGORIES];
    return [
      { value: 'all', label: 'All Categories' },
      ...cats.map((c) => ({
        value: c.id,
        label: `${c.section === 'virtues' ? 'গুণ' : 'গুনাহ'} ${toBanglaDigits(c.order)} • ${c.titleBangla}`,
      })),
    ];
  }, [sectionFilter]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (sectionFilter === 'virtues' && (row.section !== 'virtues' || row.hidden)) {
        return false;
      }
      if (sectionFilter === 'sins' && (row.section !== 'sins' || row.hidden)) {
        return false;
      }
      if (sectionFilter === 'remote' && row.source === 'builtin') {
        return false;
      }
      if (sectionFilter === 'hidden' && !row.hidden) {
        return false;
      }
      if (sectionFilter === 'all' && row.hidden) {
        return false;
      }
      if (categoryFilter !== 'all' && row.categoryId !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const catTitle = TAZKIYAH_CATEGORY_MAP[row.categoryId]?.titleBangla ?? '';
      return (
        row.textBangla.toLowerCase().includes(q) ||
        (row.arabic && row.arabic.toLowerCase().includes(q)) ||
        catTitle.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q)
      );
    });
  }, [allRows, sectionFilter, categoryFilter, query]);

  const counts = useMemo(() => {
    let virtues = 0;
    let sins = 0;
    let remote = 0;
    let hidden = 0;
    for (const r of allRows) {
      if (r.hidden) {
        hidden += 1;
      } else if (r.section === 'virtues') {
        virtues += 1;
      } else {
        sins += 1;
      }
      if (r.source !== 'builtin') remote += 1;
    }
    return { all: virtues + sins, virtues, sins, remote, hidden };
  }, [allRows]);

  const isDirty = Boolean(draft) && JSON.stringify(draft) !== baselineHash;

  const startNewItem = useCallback(() => {
    const defaultSection: TazkiyahSection =
      sectionFilter === 'sins' ? 'sins' : 'virtues';
    const defaultCat =
      categoryFilter !== 'all' && TAZKIYAH_CATEGORY_MAP[categoryFilter]
        ? TAZKIYAH_CATEGORY_MAP[categoryFilter]
        : defaultSection === 'sins'
          ? TAZKIYAH_SIN_CATEGORIES[0]
          : TAZKIYAH_VIRTUE_CATEGORIES[0];

    const sameCatItems = allRows.filter(
      (r) => r.categoryId === defaultCat.id && !r.hidden
    );
    const maxOrder = sameCatItems.reduce((m, r) => Math.max(m, r.order), 0);

    const fresh: TazkiyahDraft = {
      id: `tz-${defaultCat.section === 'virtues' ? 'v' : 's'}-${Date.now().toString(36)}`,
      isNew: true,
      section: defaultCat.section,
      categoryId: defaultCat.id,
      order: maxOrder + 1,
      arabic: '',
      textBangla: '',
    };
    setDraft(fresh);
    setBaselineHash(JSON.stringify(fresh));
  }, [sectionFilter, categoryFilter, allRows]);

  const openEditorFor = (row: (typeof allRows)[number]) => {
    const next: TazkiyahDraft = {
      id: row.id,
      isNew: false,
      section: row.section,
      categoryId: row.categoryId,
      order: row.order,
      arabic: row.arabic ?? '',
      textBangla: row.textBangla,
    };
    setDraft(next);
    setBaselineHash(JSON.stringify(next));
  };

  const requestCloseEditor = () => {
    if (isDirty) {
      setConfirmCancelOpen(true);
      return;
    }
    setDraft(null);
  };

  const handlePublish = async () => {
    if (!draft) return;
    if (!draft.textBangla.trim()) {
      toast.warning('বাংলা বিবরণ লিখুন।');
      return;
    }
    setSaving(true);
    try {
      await adminPublishTazkiyahItem({
        id: draft.id,
        section: draft.section,
        categoryId: draft.categoryId,
        order: draft.order,
        arabic: draft.section === 'virtues' ? draft.arabic : undefined,
        textBangla: draft.textBangla,
      });
      toast.success(
        draft.isNew
          ? 'নতুন আত্মশুদ্ধি পয়েন্ট প্রকাশিত হয়েছে'
          : 'আত্মশুদ্ধি পয়েন্ট আপডেট করা হয়েছে'
      );
      setDraft(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'সেভ করতে সমস্যা হয়েছে।'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOrHide = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await adminDeleteOrHideTazkiyahItem(draft.id);
      toast.success(
        isBuiltInTazkiyahId(draft.id)
          ? 'বিল্ট-ইন আইটেমটি হাইড করা হয়েছে'
          : 'আইটেমটি স্থায়ীভাবে মুছে ফেলা হয়েছে'
      );
      setConfirmDeleteOpen(false);
      setDraft(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'ডিলিট করতে সমস্যা হয়েছে।'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = async () => {
    if (!draft || !isBuiltInTazkiyahId(draft.id)) return;
    setSaving(true);
    try {
      await adminRevertBuiltInTazkiyahItem(draft.id);
      toast.success('বিল্ট-ইন মূল কন্টেন্টে ফিরিয়ে আনা হয়েছে');
      setDraft(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'রিভার্ট করতে সমস্যা হয়েছে।'
      );
    } finally {
      setSaving(false);
    }
  };

  useKeyboardSave(Boolean(draft) && !saving, () => void handlePublish());

  const draftIsBuiltIn = draft ? isBuiltInTazkiyahId(draft.id) : false;
  const draftHasRemoteOverride = draft ? Boolean(remoteMap[draft.id]) : false;

  const editorCategoryOptions = useMemo(() => {
    const list =
      draft?.section === 'sins'
        ? TAZKIYAH_SIN_CATEGORIES
        : TAZKIYAH_VIRTUE_CATEGORIES;
    return list.map((c) => ({
      value: c.id,
      label: `অধ্যায় ${toBanglaDigits(c.order)} • ${c.titleBangla}`,
    }));
  }, [draft?.section]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div
        className="px-4 sm:px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
        style={{ borderColor: 'var(--st-border)' }}
      >
        <div>
          <h1 className="text-base font-semibold tracking-tight">
            Tazkiyah Guide
          </h1>
          <p className="text-xs" style={{ color: 'var(--st-text-muted)' }}>
            Manage Noble Qualities ({counts.virtues}) & Major Sins ({counts.sins})
          </p>
        </div>

        <StudioButton variant="primary" size="sm" onClick={startNewItem}>
          <Plus className="w-3.5 h-3.5" />
          New Item
        </StudioButton>
      </div>

      {/* Filter & Search Toolbar */}
      <div
        className="px-4 sm:px-6 py-3 border-b space-y-2.5 shrink-0"
        style={{
          borderColor: 'var(--st-border)',
          backgroundColor: 'var(--st-bg-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'virtues', label: `Virtues (${counts.virtues})` },
              { id: 'sins', label: `Major Sins (${counts.sins})` },
              { id: 'remote', label: `Edited / Custom (${counts.remote})` },
              ...(counts.hidden > 0
                ? [{ id: 'hidden' as const, label: `Hidden (${counts.hidden})` }]
                : []),
            ] as Array<{ id: SectionFilter; label: string }>
          ).map((pill) => {
            const active = sectionFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setSectionFilter(pill.id);
                  setCategoryFilter('all');
                }}
                className="px-2.5 py-1 rounded-[6px] text-xs font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active
                    ? 'var(--st-accent)'
                    : 'var(--st-bg)',
                  color: active ? 'var(--accent-text)' : 'var(--st-text-secondary)',
                  border: `1px solid ${active ? 'var(--st-accent)' : 'var(--st-border)'}`,
                }}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--st-text-faint)' }}
            />
            <StudioInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Bangla, Arabic, or ID..."
              className="!pl-8"
            />
          </div>

          <StudioDropdown
            value={categoryFilter}
            onChange={(val) => setCategoryFilter(String(val))}
            options={categoryFilterOptions}
            placeholder="Filter by category"
          />
        </div>
      </div>

      {/* Item List */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        {filteredRows.length === 0 ? (
          <StudioEmptyState
            icon={<ShieldCheck className="w-5 h-5" />}
            title="No Tazkiyah items found"
            description="Try adjusting your search or filter, or add a new item."
            action={
              <StudioButton variant="primary" size="sm" onClick={startNewItem}>
                <Plus className="w-3.5 h-3.5" />
                Add Item
              </StudioButton>
            }
          />
        ) : (
          <div
            className="rounded-lg border overflow-hidden"
            style={{
              borderColor: 'var(--st-border)',
              backgroundColor: 'var(--st-bg)',
            }}
          >
            {filteredRows.map((row, idx) => {
              const cat = TAZKIYAH_CATEGORY_MAP[row.categoryId];
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => openEditorFor(row)}
                  className={`studio-hover w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    idx > 0 ? 'border-t' : ''
                  }`}
                  style={
                    idx > 0 ? { borderColor: 'var(--st-border)' } : undefined
                  }
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StudioBadge
                        tone={row.section === 'virtues' ? 'emerald' : 'danger'}
                      >
                        {row.section === 'virtues' ? 'গুণাবলী' : 'কবীরা গুনাহ'}
                      </StudioBadge>
                      {row.hidden && <StudioBadge tone="amber">Hidden</StudioBadge>}
                      {!row.hidden && row.source === 'override' && (
                        <StudioBadge tone="blue">Edited</StudioBadge>
                      )}
                      {!row.hidden && row.source === 'remote' && (
                        <StudioBadge tone="emerald">Custom</StudioBadge>
                      )}
                      <span
                        className="text-[11px] truncate"
                        style={{ color: 'var(--st-text-muted)' }}
                      >
                        {cat?.titleBangla ?? row.categoryId} • #{toBanglaDigits(row.order)}
                      </span>
                    </div>
                    {row.arabic && (
                      <p
                        dir="rtl"
                        className="font-indopak text-sm leading-snug text-right opacity-85"
                        style={{ color: 'var(--st-accent)' }}
                      >
                        {normalizeIndoPakText(row.arabic)}
                      </p>
                    )}
                    <p
                      className={`text-[13px] leading-snug line-clamp-2 ${
                        row.hidden ? 'line-through opacity-60' : ''
                      }`}
                    >
                      {row.textBangla}
                    </p>
                  </div>
                  <ChevronRight
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--st-text-faint)' }}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Editor Sheet */}
      <StudioEditorSheet
        open={Boolean(draft)}
        onCloseRequest={requestCloseEditor}
        header={
          draft && (
            <StudioEditorHeader
              title={draft.isNew ? 'New Tazkiyah Item' : 'Edit Tazkiyah Item'}
              statusBadge={
                draft.isNew
                  ? { label: 'New', tone: 'blue' }
                  : draftHasRemoteOverride
                    ? { label: 'Edited', tone: 'emerald' }
                    : { label: 'Built-in', tone: 'neutral' }
              }
              saving={saving}
              isPublishedClean={!draft.isNew && !isDirty}
              onRevert={
                draftIsBuiltIn && draftHasRemoteOverride
                  ? () => void handleRevert()
                  : undefined
              }
              onDelete={
                !draft.isNew ? () => setConfirmDeleteOpen(true) : undefined
              }
              deleteTitle={draftIsBuiltIn ? 'Hide built-in item' : 'Delete item'}
              onCancel={requestCloseEditor}
              onPublish={() => void handlePublish()}
            />
          )
        }
      >
        {draft && (
          <div className="px-5 py-5 space-y-6">
            <StudioSection title="Classification">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <StudioField label="Section">
                  <StudioDropdown
                    value={draft.section}
                    onChange={(val) => {
                      const nextSec = val as TazkiyahSection;
                      const firstCat =
                        nextSec === 'sins'
                          ? TAZKIYAH_SIN_CATEGORIES[0]
                          : TAZKIYAH_VIRTUE_CATEGORIES[0];
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              section: nextSec,
                              categoryId: firstCat.id,
                            }
                          : null
                      );
                    }}
                    options={[
                      { value: 'virtues', label: 'উত্তম গুণাবলী (Virtues)' },
                      { value: 'sins', label: 'কবীরা গুনাহ (Major Sins)' },
                    ]}
                  />
                </StudioField>

                <StudioField label="Order">
                  <StudioInput
                    type="number"
                    min={0}
                    max={100000}
                    value={draft.order}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              order: Math.max(
                                0,
                                Number.parseInt(e.target.value || '0', 10) || 0
                              ),
                            }
                          : null
                      )
                    }
                  />
                </StudioField>
              </div>

              <StudioField label="Category">
                <StudioDropdown
                  value={draft.categoryId}
                  onChange={(val) =>
                    setDraft((prev) =>
                      prev ? { ...prev, categoryId: String(val) } : null
                    )
                  }
                  options={editorCategoryOptions}
                />
              </StudioField>
            </StudioSection>

            <StudioSection title="Content">
              {draft.section === 'virtues' && (
                <StudioField
                  label="Arabic Term (Optional)"
                  hint="Displayed in IndoPak calligraphy style above the Bangla description"
                >
                  <StudioInput
                    dir="rtl"
                    value={draft.arabic}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, arabic: e.target.value } : null
                      )
                    }
                    placeholder="যেমন: الإخلاص"
                    className="font-indopak text-right text-base"
                  />
                </StudioField>
              )}

              <StudioField label="Bangla Description" required>
                <StudioTextarea
                  rows={4}
                  value={draft.textBangla}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, textBangla: e.target.value } : null
                    )
                  }
                  placeholder="বাংলা বিবরণ লিখুন..."
                />
              </StudioField>
            </StudioSection>
          </div>
        )}
      </StudioEditorSheet>

      <StudioConfirmDialog
        open={confirmDeleteOpen}
        title={draftIsBuiltIn ? 'Hide built-in item?' : 'Delete custom item?'}
        description={
          draftIsBuiltIn
            ? 'This will hide the item for all users. You can restore it anytime from the Hidden filter.'
            : 'This will permanently delete the custom item from Firestore for all users.'
        }
        confirmLabel={draftIsBuiltIn ? 'Hide Item' : 'Delete Item'}
        destructive
        loading={saving}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDeleteOrHide()}
      />

      <StudioConfirmDialog
        open={confirmCancelOpen}
        title="Discard unsaved changes?"
        description="Your edits have not been published yet."
        confirmLabel="Discard"
        destructive
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={() => {
          setConfirmCancelOpen(false);
          setDraft(null);
        }}
      />
    </div>
  );
}
