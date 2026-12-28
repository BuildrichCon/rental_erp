export interface PaginationParams {
  enabled: boolean;
  page: number;
  limit: number;
  skip: number;
  take?: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * Parses optional `?page=1&limit=25` query params.
 * When neither is provided, returns `enabled: false` so existing callers
 * (dropdowns, exports, tests) remain 100% backwards-compatible.
 */
export function parsePagination(query: Record<string, any>, defaultLimit = 25, maxLimit = 500): PaginationParams {
  const hasPage = query.page !== undefined && query.page !== '';
  const hasLimit = query.limit !== undefined && query.limit !== '';
  if (!hasPage && !hasLimit) {
    return { enabled: false, page: 1, limit: defaultLimit, skip: 0, take: undefined };
  }
  const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(String(query.limit || defaultLimit), 10) || defaultLimit));
  return {
    enabled: true,
    page,
    limit,
    skip: (page - 1) * limit,
    take: limit,
  };
}

export function buildPaginationMeta(total: number, page: number, limit: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
