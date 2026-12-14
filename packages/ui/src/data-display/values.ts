export function normalizeProgress(value: number): number {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

export function paginationBounds(
  page: number,
  pageSize: number,
  totalItems: number,
) {
  const size = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 1;
  const items =
    Number.isSafeInteger(totalItems) && totalItems > 0 ? totalItems : 0;
  const totalPages = Math.ceil(items / size);
  const requested = Number.isSafeInteger(page) ? page : 1;
  const currentPage =
    totalPages === 0 ? 0 : Math.min(totalPages, Math.max(1, requested));
  return { page: currentPage, pageSize: size, totalPages };
}
