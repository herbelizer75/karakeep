"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/lib/i18n/client";

import type { MapFilter } from "./group";
import { NO_FILTER } from "./group";
import { useSavedViews } from "./savedViews";

const PERIODS = [
  [0, "map.period_0"],
  [30, "map.period_30"],
  [180, "map.period_180"],
  [365, "map.period_365"],
] as const;
const selectClass =
  "h-9 max-w-full rounded-md border bg-background px-2 text-sm";

export default function MapFilterBar({
  filter,
  onChange,
  tags,
  lists,
}: {
  filter: MapFilter;
  onChange: (filter: MapFilter) => void;
  tags: string[];
  lists: { id: string; name: string }[];
}) {
  const { t } = useTranslation();
  const { views, save, remove } = useSavedViews();
  const [name, setName] = useState("");
  const set = (patch: Partial<MapFilter>) => onChange({ ...filter, ...patch });
  const active = views.find(
    (v) => JSON.stringify(v.filter) === JSON.stringify(filter),
  );
  const filtered = JSON.stringify(filter) !== JSON.stringify(NO_FILTER);

  return (
    <>
      <select
        value={filter.tag}
        onChange={(e) => set({ tag: e.target.value })}
        aria-label={t("map.filter")}
        className={selectClass}
      >
        <option value="">{t("map.all_tags")}</option>
        {tags.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      {lists.length > 0 && (
        <select
          value={filter.listId}
          onChange={(e) => set({ listId: e.target.value })}
          aria-label={t("map.filter_list")}
          className={selectClass}
        >
          <option value="">{t("map.all_lists")}</option>
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
        </select>
      )}
      <select
        value={filter.days}
        onChange={(e) => set({ days: Number(e.target.value) })}
        aria-label={t("map.filter_period")}
        className={selectClass}
      >
        {PERIODS.map(([days, label]) => (
          <option key={days} value={days}>
            {t(label)}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-1.5 text-sm">
        <input
          type="checkbox"
          checked={filter.favourite}
          onChange={(e) => set({ favourite: e.target.checked })}
        />
        {t("map.only_favourites")}
      </label>
      {filtered && (
        <Button variant="ghost" size="sm" onClick={() => onChange(NO_FILTER)}>
          {t("map.reset_filter")}
        </Button>
      )}
      <span className="mx-1 hidden h-6 border-s sm:block" />
      {views.length > 0 && (
        <select
          value={active?.name ?? ""}
          onChange={(e) => {
            const view = views.find((v) => v.name === e.target.value);
            if (view) {
              onChange(view.filter);
            }
          }}
          aria-label={t("map.views")}
          className={selectClass}
        >
          <option value="" disabled>
            {t("map.views")}
          </option>
          {views.map((v) => (
            <option key={v.name} value={v.name}>
              {v.name}
            </option>
          ))}
        </select>
      )}
      {active && (
        <Button variant="ghost" size="sm" onClick={() => remove(active.name)}>
          {t("map.view_delete")}
        </Button>
      )}
      {filtered && !active && (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) {
              save({ name: name.trim(), filter });
              setName("");
            }
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("map.view_name")}
            aria-label={t("map.view_name")}
            className="h-9 w-40"
          />
          <Button type="submit" variant="outline" size="sm">
            {t("map.view_save")}
          </Button>
        </form>
      )}
    </>
  );
}
