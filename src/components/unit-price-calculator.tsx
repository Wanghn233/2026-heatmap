"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  Copy,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import {
  type CompareGroup,
  type CompareItem,
  type DimensionId,
  DIMENSION_LIST,
  DIMENSIONS,
  type SpecSegment,
  type UnitPriceStore,
  createDefaultStore,
  createGroup,
  createItem,
  createSpec,
  evaluateCompareItem,
  formatBaseQty,
  formatMoney,
  formatNumberCompact,
  loadUnitPriceStore,
  makeId,
  saveUnitPriceStore,
} from "@/lib/unit-price";

export function UnitPriceCalculator() {
  const [store, setStore] = useState<UnitPriceStore>(() => createDefaultStore());
  const hydratedRef = useRef(false);

  const [renamingGroup, setRenamingGroup] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");

  useEffect(() => {
    const saved = loadUnitPriceStore();
    if (saved) {
      setStore(saved);
    }
    hydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveUnitPriceStore(store);
  }, [store]);

  const activeGroup = useMemo(() => {
    return (
      store.groups.find((g) => g.id === store.activeGroupId) ?? store.groups[0]
    );
  }, [store]);

  const dimConfig = DIMENSIONS[activeGroup.dimension];

  // For count dimension, infer preferred unit label from the first item's first spec (e.g. 抽 / 片 / 包)
  const preferredCountUnit = useMemo(() => {
    if (activeGroup.dimension !== "count") return undefined;
    const firstUnit = activeGroup.items[0]?.specs[0]?.unit;
    return firstUnit || "个";
  }, [activeGroup]);

  const activeNormShortLabel = useMemo(() => {
    const found = dimConfig.normOptions.find(
      (n) => n.value === activeGroup.normValue,
    );
    if (activeGroup.dimension === "count" && preferredCountUnit) {
      return `${activeGroup.normValue}${preferredCountUnit}`;
    }
    return found
      ? found.shortLabel
      : `${activeGroup.normValue}${dimConfig.baseUnitLabel}`;
  }, [activeGroup.dimension, activeGroup.normValue, dimConfig, preferredCountUnit]);

  const updateActiveGroup = (updater: (group: CompareGroup) => CompareGroup) => {
    setStore((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === activeGroup.id
          ? { ...updater(g), updatedAt: Date.now() }
          : g,
      ),
    }));
  };

  const handleSelectGroup = (groupId: string) => {
    setRenamingGroup(false);
    setCreatingGroup(false);
    setStore((prev) => ({ ...prev, activeGroupId: groupId }));
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const name =
      newGroupName.trim() || `比价组 ${store.groups.length + 1}`;
    const nextGroup = createGroup(name, activeGroup.dimension);
    setStore((prev) => ({
      activeGroupId: nextGroup.id,
      groups: [...prev.groups, nextGroup],
    }));
    setNewGroupName("");
    setCreatingGroup(false);
  };

  const handleStartRename = () => {
    setRenameDraft(activeGroup.name);
    setRenamingGroup(true);
    setCreatingGroup(false);
  };

  const handleCommitRename = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = renameDraft.trim();
    if (trimmed) {
      updateActiveGroup((g) => ({ ...g, name: trimmed }));
    }
    setRenamingGroup(false);
  };

  const handleDeleteGroup = () => {
    if (store.groups.length <= 1) {
      handleClearGroup();
      return;
    }
    setStore((prev) => {
      const remaining = prev.groups.filter((g) => g.id !== activeGroup.id);
      return {
        activeGroupId: remaining[0].id,
        groups: remaining,
      };
    });
    setRenamingGroup(false);
  };

  const handleClearGroup = () => {
    updateActiveGroup((g) => ({
      ...g,
      budget: "",
      items: [createItem(g.dimension), createItem(g.dimension)],
    }));
  };

  const handleSwitchDimension = (nextDim: DimensionId) => {
    if (nextDim === activeGroup.dimension) return;
    const nextConfig = DIMENSIONS[nextDim];
    updateActiveGroup((g) => ({
      ...g,
      dimension: nextDim,
      normValue: nextConfig.defaultNormValue,
      items: g.items.map((item) => ({
        ...item,
        specs: item.specs.map((sp) => ({
          ...sp,
          unit: nextConfig.defaultUnit,
        })),
      })),
    }));
  };

  const updateItem = (
    itemId: string,
    updater: (item: CompareItem) => CompareItem,
  ) => {
    updateActiveGroup((g) => ({
      ...g,
      items: g.items.map((it) => (it.id === itemId ? updater(it) : it)),
    }));
  };

  const handleAddItem = () => {
    updateActiveGroup((g) => ({
      ...g,
      items: [...g.items, createItem(g.dimension)],
    }));
  };

  const handleDuplicateItem = (item: CompareItem) => {
    const cloned: CompareItem = {
      ...item,
      id: makeId("it"),
      name: item.name ? `${item.name} 副本` : "",
      specs: item.specs.map((sp) => ({ ...sp, id: makeId("sp") })),
    };
    updateActiveGroup((g) => {
      const idx = g.items.findIndex((it) => it.id === item.id);
      const nextItems = [...g.items];
      nextItems.splice(idx + 1, 0, cloned);
      return { ...g, items: nextItems };
    });
  };

  const handleDeleteItem = (itemId: string) => {
    updateActiveGroup((g) => {
      if (g.items.length <= 1) {
        return { ...g, items: [createItem(g.dimension)] };
      }
      return { ...g, items: g.items.filter((it) => it.id !== itemId) };
    });
  };

  const handleUpdateSpec = (
    itemId: string,
    specId: string,
    patch: Partial<SpecSegment>,
  ) => {
    updateItem(itemId, (it) => ({
      ...it,
      specs: it.specs.map((sp) => (sp.id === specId ? { ...sp, ...patch } : sp)),
    }));
  };

  const handleAddSpec = (itemId: string) => {
    updateItem(itemId, (it) => {
      const lastUnit = it.specs[it.specs.length - 1]?.unit ?? dimConfig.defaultUnit;
      return {
        ...it,
        specs: [
          ...it.specs,
          { ...createSpec(activeGroup.dimension), unit: lastUnit },
        ],
      };
    });
  };

  const handleRemoveSpec = (itemId: string, specId: string) => {
    updateItem(itemId, (it) => {
      if (it.specs.length <= 1) return it;
      return { ...it, specs: it.specs.filter((sp) => sp.id !== specId) };
    });
  };

  const evaluations = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateCompareItem>>();
    for (const item of activeGroup.items) {
      map.set(
        item.id,
        evaluateCompareItem(
          item,
          activeGroup.dimension,
          activeGroup.normValue,
          activeGroup.budget,
        ),
      );
    }
    return map;
  }, [activeGroup]);

  const { bestNormalizedPrice, validCount } = useMemo(() => {
    let min = Infinity;
    let count = 0;
    for (const ev of evaluations.values()) {
      if (ev.valid) {
        count += 1;
        if (ev.normalizedPrice < min) min = ev.normalizedPrice;
      }
    }
    return {
      bestNormalizedPrice: count > 0 ? min : null,
      validCount: count,
    };
  }, [evaluations]);

  const handleSortByPrice = () => {
    updateActiveGroup((g) => {
      const sorted = [...g.items].sort((a, b) => {
        const ea = evaluations.get(a.id);
        const eb = evaluations.get(b.id);
        const aVal = ea?.valid ? ea.normalizedPrice : Infinity;
        const bVal = eb?.valid ? eb.normalizedPrice : Infinity;
        return aVal - bVal;
      });
      return { ...g, items: sorted };
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3 border-b border-hairline pb-3">
        <div className="flex items-center gap-2.5">
          <Link
            href="/studio/tools"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-ink"
            aria-label="返回工具箱"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-[20px] font-semibold tracking-[-0.025em] text-ink">
              单价对比计算器
            </h1>
            <p className="text-[12px] text-muted">
              支持套装多规格累加 · 自动保存在本地浏览器
            </p>
          </div>
        </div>
      </div>

      {/* Comparison Groups Bar */}
      <div className="space-y-2">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {store.groups.map((grp) => {
            const active = grp.id === activeGroup.id;
            return (
              <button
                key={grp.id}
                type="button"
                onClick={() => handleSelectGroup(grp.id)}
                className={`h-8 shrink-0 rounded-full border px-3 text-[13px] font-medium transition-colors duration-150 ${
                  active
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-hairline bg-surface text-muted hover:text-ink"
                }`}
              >
                {grp.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setCreatingGroup((v) => !v);
              setRenamingGroup(false);
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-dashed border-hairline bg-surface px-3 text-[13px] font-medium text-muted transition-colors duration-150 hover:border-accent hover:text-accent"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新建组</span>
          </button>
        </div>

        {/* Inline New Group Form */}
        {creatingGroup && (
          <form
            onSubmit={handleCreateGroup}
            autoComplete="off"
            className="flex items-center gap-2 rounded-xl border border-hairline bg-surface p-2.5"
          >
            <input
              type="text"
              autoComplete="off"
              data-form-type="other"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="组名，如：牛奶比价、抽纸比价"
              autoFocus
              className="h-9 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-[15px] text-ink outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="h-9 shrink-0 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white"
            >
              创建
            </button>
            <button
              type="button"
              onClick={() => setCreatingGroup(false)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle"
              aria-label="取消"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Inline Rename Group Form */}
        {renamingGroup && (
          <form
            onSubmit={handleCommitRename}
            autoComplete="off"
            className="flex items-center gap-2 rounded-xl border border-hairline bg-surface p-2.5"
          >
            <input
              type="text"
              autoComplete="off"
              data-form-type="other"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              placeholder="输入新的对比组名称"
              autoFocus
              className="h-9 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-[15px] text-ink outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white"
            >
              <Check className="h-3.5 w-3.5" />
              <span>保存</span>
            </button>
            <button
              type="button"
              onClick={() => setRenamingGroup(false)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle"
              aria-label="取消"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Active Group Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleStartRename}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-subtle hover:text-ink"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>重命名</span>
            </button>
            <button
              type="button"
              onClick={handleClearGroup}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-subtle hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>清空当前</span>
            </button>
            {store.groups.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteGroup}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-subtle hover:text-[#ef4444]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>删除该组</span>
              </button>
            )}
          </div>
          {validCount >= 2 && (
            <button
              type="button"
              onClick={handleSortByPrice}
              className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface px-2.5 py-1 font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>按单价排序</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls Card: Dimension + Norm Basis + Budget Reverse Calc */}
      <div className="space-y-3 rounded-xl border border-hairline bg-surface p-3.5">
        {/* Dimension Selector */}
        <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-subtle p-1">
          {DIMENSION_LIST.map((dim) => {
            const active = dim.id === activeGroup.dimension;
            return (
              <button
                key={dim.id}
                type="button"
                onClick={() => handleSwitchDimension(dim.id)}
                className={`h-8 rounded-md text-[13px] font-medium transition-colors duration-150 ${
                  active
                    ? "bg-surface text-ink shadow-xs"
                    : "text-muted hover:text-ink"
                }`}
              >
                {dim.label}
              </button>
            );
          })}
        </div>

        {/* Normalization Target */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12px] font-medium text-muted">
            归一化基准
          </span>
          {dimConfig.normOptions.map((opt) => {
            const active = opt.value === activeGroup.normValue;
            const displayLabel =
              activeGroup.dimension === "count" && preferredCountUnit
                ? `每 ${opt.value} ${preferredCountUnit}`
                : opt.label;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  updateActiveGroup((g) => ({ ...g, normValue: opt.value }))
                }
                className={`h-7 rounded-md border px-2.5 text-[12px] font-medium transition-colors duration-150 ${
                  active
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-hairline bg-canvas text-muted hover:text-ink"
                }`}
              >
                {displayLabel}
              </button>
            );
          })}
        </div>

        {/* Budget Reverse Calculator */}
        <div className="flex items-center gap-2 border-t border-hairline pt-2.5">
          <span className="shrink-0 text-[12px] font-medium text-muted">
            预算反算
          </span>
          <div className="relative flex flex-1 items-center">
            <span className="pointer-events-none absolute left-2.5 text-[14px] text-muted">
              ¥
            </span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="nope"
              data-form-type="other"
              value={activeGroup.budget}
              onChange={(e) =>
                updateActiveGroup((g) => ({ ...g, budget: e.target.value }))
              }
              placeholder="输入金额，如 100（可选）"
              className="h-9 w-full rounded-lg border border-hairline bg-canvas pr-8 pl-6 text-[15px] text-ink outline-none tabular-nums focus:border-accent"
            />
            {activeGroup.budget && (
              <button
                type="button"
                onClick={() => updateActiveGroup((g) => ({ ...g, budget: "" }))}
                aria-label="清除预算"
                className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded text-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Comparison Item Cards */}
      <div className="space-y-3">
        {activeGroup.items.map((item, idx) => {
          const ev = evaluations.get(item.id);
          const isBest =
            Boolean(ev?.valid) &&
            bestNormalizedPrice !== null &&
            validCount >= 2 &&
            Math.abs((ev?.normalizedPrice ?? 0) - bestNormalizedPrice) < 1e-9;

          const diffPct =
            ev?.valid &&
            bestNormalizedPrice !== null &&
            bestNormalizedPrice > 0 &&
            !isBest &&
            validCount >= 2
              ? ((ev.normalizedPrice - bestNormalizedPrice) /
                  bestNormalizedPrice) *
                100
              : null;

          const diffMoney =
            ev?.valid &&
            bestNormalizedPrice !== null &&
            !isBest &&
            validCount >= 2
              ? ev.normalizedPrice - bestNormalizedPrice
              : null;

          return (
            <div
              key={item.id}
              className={`rounded-xl border bg-surface p-3.5 transition-colors duration-150 ${
                isBest
                  ? "border-done ring-1 ring-done/25"
                  : "border-hairline"
              }`}
            >
              {/* Card Header: Name + Status Badge + Actions */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  autoComplete="off"
                  data-form-type="other"
                  value={item.name}
                  onChange={(e) =>
                    updateItem(item.id, (it) => ({
                      ...it,
                      name: e.target.value,
                    }))
                  }
                  placeholder={`方案 ${idx + 1}（如：A店 2瓶装）`}
                  className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-muted/70"
                />

                {isBest && (
                  <span className="shrink-0 rounded-full bg-done/15 px-2.5 py-0.5 text-[12px] font-semibold text-done">
                    最划算
                  </span>
                )}
                {diffPct !== null && (
                  <span className="shrink-0 rounded-full bg-warn/12 px-2 py-0.5 text-[12px] font-medium text-warn tabular-nums">
                    贵 {formatNumberCompact(diffPct, 1)}%
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => handleDuplicateItem(item)}
                  title="复制此方案"
                  aria-label="复制此方案"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteItem(item.id)}
                  title="删除此方案"
                  aria-label="删除此方案"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-[#ef4444]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Price Input */}
              <div className="mt-2.5 flex items-center gap-2">
                <span className="w-14 shrink-0 text-[13px] text-muted">
                  实付总价
                </span>
                <div className="relative flex flex-1 items-center">
                  <span className="pointer-events-none absolute left-3 text-[15px] font-medium text-muted">
                    ¥
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="nope"
                    data-form-type="other"
                    value={item.price}
                    onChange={(e) =>
                      updateItem(item.id, (it) => ({
                        ...it,
                        price: e.target.value,
                      }))
                    }
                    placeholder="0.00"
                    className="h-10 w-full rounded-lg border border-hairline bg-canvas pr-3 pl-7 text-[16px] font-medium text-ink outline-none tabular-nums focus:border-accent"
                  />
                </div>
              </div>

              {/* Multi-spec Accumulation Rows */}
              <div className="mt-2.5 space-y-2">
                {item.specs.map((spec, sIdx) => (
                  <div
                    key={spec.id}
                    className="flex items-center gap-1.5"
                  >
                    <span className="w-14 shrink-0 text-[13px] text-muted">
                      {sIdx === 0 ? "规格数量" : `+ 规格 ${sIdx + 1}`}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      data-form-type="other"
                      value={spec.amount}
                      onChange={(e) =>
                        handleUpdateSpec(item.id, spec.id, {
                          amount: e.target.value,
                        })
                      }
                      placeholder="规格"
                      className="h-10 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-2.5 text-[15px] text-ink outline-none tabular-nums focus:border-accent"
                    />
                    <select
                      value={spec.unit}
                      onChange={(e) =>
                        handleUpdateSpec(item.id, spec.id, {
                          unit: e.target.value,
                        })
                      }
                      aria-label="单位"
                      className="h-10 w-[68px] shrink-0 rounded-lg border border-hairline bg-canvas px-2 text-[14px] text-ink outline-none focus:border-accent"
                    >
                      {dimConfig.units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                    <span className="shrink-0 text-[13px] font-medium text-muted">
                      ×
                    </span>
                    <input
                      type="text"
                      inputMode="text"
                      autoComplete="off"
                      data-form-type="other"
                      value={spec.count}
                      onChange={(e) =>
                        handleUpdateSpec(item.id, spec.id, {
                          count: e.target.value,
                        })
                      }
                      placeholder="1"
                      title="份数，支持如 3*10"
                      className="h-10 w-[64px] shrink-0 rounded-lg border border-hairline bg-canvas px-2 text-center text-[15px] text-ink outline-none tabular-nums focus:border-accent"
                    />
                    {item.specs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSpec(item.id, spec.id)}
                        aria-label="移除该规格"
                        className="flex h-8 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-[#ef4444]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                <div className="flex items-center justify-between pl-14">
                  <button
                    type="button"
                    onClick={() => handleAddSpec(item.id)}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>附加规格（套装 / 赠品）</span>
                  </button>
                  {ev?.valid && (
                    <span className="text-[12px] text-muted tabular-nums">
                      合计{" "}
                      {formatBaseQty(
                        ev.totalBaseQty,
                        activeGroup.dimension,
                        preferredCountUnit,
                      )}
                    </span>
                  )}
                </div>
              </div>

              {/* Result Bar */}
              {ev?.valid && (
                <div className="mt-3 space-y-1.5 rounded-lg bg-subtle/65 px-3 py-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`text-[18px] font-bold tabular-nums ${
                          isBest ? "text-done" : "text-ink"
                        }`}
                      >
                        ¥{formatMoney(ev.normalizedPrice)}
                      </span>
                      <span className="text-[12px] text-muted">
                        / {activeNormShortLabel}
                      </span>
                    </div>
                    <span className="text-[12px] text-muted tabular-nums">
                      {diffMoney !== null
                        ? `每 ${activeNormShortLabel} 多花 ¥${formatMoney(diffMoney)}`
                        : `折合 ¥${formatMoney(ev.unitPricePerBase)} / ${
                            activeGroup.dimension === "count"
                              ? preferredCountUnit || "个"
                              : dimConfig.baseUnitLabel
                          }`}
                    </span>
                  </div>

                  {ev.budgetResult && (
                    <div className="space-y-0.5 border-t border-hairline/80 pt-1.5 text-[12px] text-ink/90 tabular-nums">
                      {ev.budgetResult.wholePacks > 0 ? (
                        <p>
                          <span className="font-medium text-accent">
                            ¥{formatNumberCompact(ev.budgetResult.budgetNum, 2)}{" "}
                            整买：
                          </span>
                          可买{" "}
                          <span className="font-semibold">
                            {ev.budgetResult.wholePacks} 份
                          </span>
                          （共{" "}
                          {formatBaseQty(
                            ev.budgetResult.wholeTotalBaseQty,
                            activeGroup.dimension,
                            preferredCountUnit,
                          )}
                          ），花 ¥{formatMoney(ev.budgetResult.wholeSpent)}，余 ¥
                          {formatMoney(ev.budgetResult.wholeRemaining)}
                        </p>
                      ) : (
                        <p className="text-muted">
                          ¥{formatNumberCompact(ev.budgetResult.budgetNum, 2)}{" "}
                          不够买 1 份（还差 ¥
                          {formatMoney(
                            ev.priceNum - ev.budgetResult.budgetNum,
                          )}
                          ）
                        </p>
                      )}
                      <p className="text-muted">
                        理论折算：约{" "}
                        {formatNumberCompact(ev.budgetResult.exactPacks, 2)} 份
                        （约{" "}
                        {formatBaseQty(
                          ev.budgetResult.exactTotalBaseQty,
                          activeGroup.dimension,
                          preferredCountUnit,
                        )}
                        ）
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Item Button */}
      <button
        type="button"
        onClick={handleAddItem}
        className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-hairline bg-surface text-[14px] font-medium text-accent transition-colors duration-150 hover:border-accent hover:bg-accent-soft/40"
      >
        <Plus className="h-4 w-4" />
        <span>添加对比方案</span>
      </button>
    </div>
  );
}
