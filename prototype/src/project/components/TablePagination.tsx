/**
 * Lightweight, accessible client-side pagination bar for large analytical tables (ST-02).
 *
 * Strictly displays the active slice AFTER full global filtering and sorting so facets,
 * totals, charts, and transition matrices remain page-independent.
 */
import { t } from '../../i18n/t';
import { fmtCount, PAGE_SIZE_OPTIONS, type PageSizeOption } from '../state';

export interface TablePaginationProps {
  page: number;
  pageSize: PageSizeOption;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  testId?: string;
}

export function TablePagination({
  page,
  pageSize,
  totalItems,
  totalPages,
  startIndex,
  endIndex,
  onPageChange,
  onPageSizeChange,
  testId,
}: TablePaginationProps) {
  if (totalItems === 0) return null;

  return (
    <nav className="pj-pagination" aria-label={t('pj.pg.aria')} data-testid={testId ?? 'table-pagination'}>
      <span className="pj-pg-range num">
        {t('pj.pg.showingRange', {
          start: fmtCount(startIndex),
          end: fmtCount(endIndex),
          total: fmtCount(totalItems),
        })}
      </span>

      <div className="pj-pg-controls">
        <label className="pj-pg-size">
          <span>{t('pj.pg.rowsPerPage')}</span>
          <select
            className="pj-ctx-select"
            aria-label={t('pj.pg.rowsPerPageAria')}
            value={pageSize}
            onChange={(e) => {
              const nextSize = Number(e.target.value) as PageSizeOption;
              onPageSizeChange(PAGE_SIZE_OPTIONS.includes(nextSize) ? nextSize : 50);
            }}
          >
            {PAGE_SIZE_OPTIONS.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>
        </label>

        {totalPages > 1 && (
          <div className="pj-pg-nav">
            <button
              type="button"
              className="btn btn--sm"
              disabled={page <= 1}
              onClick={() => onPageChange(Math.max(1, page - 1))}
            >
              {t('pj.pg.prev')}
            </button>
            <span className="pj-pg-indicator num" aria-live="polite">
              {t('pj.pg.pageOf', { page: fmtCount(page), total: fmtCount(totalPages) })}
            </span>
            <button
              type="button"
              className="btn btn--sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            >
              {t('pj.pg.next')}
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
