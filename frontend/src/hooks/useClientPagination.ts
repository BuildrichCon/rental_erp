import { useState, useMemo, useEffect } from 'react';

export function useClientPagination<T>(items: T[], initialLimit = 10) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialLimit);

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedItems = useMemo(() => {
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * limit;
    return items.slice(start, start + limit);
  }, [items, page, limit, totalPages]);

  const handleLimitChange = (nextLimit: number) => {
    setLimit(nextLimit);
    setPage(1);
  };

  return {
    page: Math.min(Math.max(1, page), totalPages),
    limit,
    total,
    totalPages,
    paginatedItems,
    setPage,
    setLimit: handleLimitChange,
  };
}
