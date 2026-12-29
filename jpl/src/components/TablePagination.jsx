import { ChevronLeft, ChevronRight } from 'lucide-react'
import './TablePagination.css'

export const TABLE_PAGE_SIZE = 10

export default function TablePagination({ currentPage, itemLabel, onPageChange, totalItems }) {
  const pageCount = Math.ceil(totalItems / TABLE_PAGE_SIZE)
  const firstItem = totalItems === 0 ? 0 : (currentPage - 1) * TABLE_PAGE_SIZE + 1
  const lastItem = Math.min(currentPage * TABLE_PAGE_SIZE, totalItems)

  return (
    <div className="admin-table-pagination">
      <p aria-live="polite">
        Showing <strong>{firstItem}-{lastItem}</strong> of <strong>{totalItems}</strong> {itemLabel}
      </p>
      {pageCount > 1 && (
        <nav className="admin-pagination-controls" aria-label={`${itemLabel} pages`}>
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            <ChevronLeft size={14} aria-hidden="true" />
            Previous
          </button>
          <span>Page <strong>{currentPage}</strong> of <strong>{pageCount}</strong></span>
          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= pageCount}
          >
            Next
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  )
}
