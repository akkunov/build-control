"use client";

import { Button, IconButton } from "../controls/button";
import type { Density } from "../controls/field";
import { Input } from "../controls/input";
import { Select, type SelectOption } from "../controls/select";
import {
  icon_chevron_left,
  icon_chevron_right,
  icon_search,
} from "../icons.generated";
import { paginationBounds } from "./values";
import styles from "./data-display.module.css";

export type PaginationProps = {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  pageSizes?: readonly number[];
  onPageSizeChange?: (size: number) => void;
  density?: Density;
  labels: {
    navigation: string;
    previous: string;
    next: string;
    pageSize: string;
    empty: string;
    page: (page: number, totalPages: number) => string;
  };
};
export function Pagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  pageSizes,
  onPageSizeChange,
  density = "desktop",
  labels,
}: PaginationProps) {
  const {
    page: current,
    pageSize: size,
    totalPages,
  } = paginationBounds(page, pageSize, totalItems);
  const choices = [
    ...new Set(
      [size, ...(pageSizes ?? [])].filter(
        (option) => Number.isSafeInteger(option) && option > 0,
      ),
    ),
  ].sort((a, b) => a - b);
  const controlSize = density === "mobile" ? "l" : "m";
  return (
    <nav
      data-family="pagination"
      aria-label={labels.navigation}
      className={styles.pagination}
    >
      <div className={styles.paginationSteps}>
        <IconButton
          icon={icon_chevron_left}
          label={labels.previous}
          size={controlSize}
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
        />
        <span
          className="bc-type-auth-body-emphasis"
          aria-current={current ? "page" : undefined}
          aria-live="polite"
        >
          {current ? labels.page(current, totalPages) : labels.empty}
        </span>
        <IconButton
          icon={icon_chevron_right}
          label={labels.next}
          size={controlSize}
          disabled={current >= totalPages}
          onClick={() => onPageChange(current + 1)}
        />
      </div>
      {onPageSizeChange && choices.length > 1 && (
        <Select
          density={density}
          label={labels.pageSize}
          value={String(size)}
          options={choices.map((choice) => ({
            value: String(choice),
            label: String(choice),
          }))}
          onChange={(event) => {
            const next = choices.find(
              (choice) => String(choice) === event.currentTarget.value,
            );
            if (next !== undefined && next !== size) onPageSizeChange(next);
          }}
        />
      )}
    </nav>
  );
}

export type InlineFilter = {
  id: string;
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
};
export type InlineFiltersProps = {
  label: string;
  search: { label: string; value: string; onChange: (value: string) => void };
  filters?: readonly InlineFilter[];
  applyLabel: string;
  resetLabel: string;
  onApply: () => void;
  onReset: () => void;
  density?: Density;
  disabled?: boolean;
};
export function InlineFilters({
  label,
  search,
  filters,
  applyLabel,
  resetLabel,
  onApply,
  onReset,
  density = "desktop",
  disabled,
}: InlineFiltersProps) {
  const size = density === "mobile" ? "l" : "m";
  return (
    <form
      aria-label={label}
      data-family="inline-filters"
      className={styles.filters}
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) onApply();
      }}
    >
      <Input
        type="search"
        trailingIcon={icon_search}
        label={search.label}
        density={density}
        disabled={disabled}
        value={search.value}
        onChange={(event) => search.onChange(event.currentTarget.value)}
      />
      {filters?.map((filter) => (
        <Select
          key={filter.id}
          label={filter.label}
          density={density}
          options={filter.options}
          value={filter.value}
          disabled={disabled || filter.disabled}
          onChange={(event) => filter.onChange(event.currentTarget.value)}
        />
      ))}
      <div className={styles.actions}>
        <Button
          variant="secondary"
          size={size}
          disabled={disabled}
          onClick={onReset}
        >
          {resetLabel}
        </Button>
        <Button type="submit" size={size} disabled={disabled}>
          {applyLabel}
        </Button>
      </div>
    </form>
  );
}
