interface Props {
  label: string;
  page: number;
  hasMore: boolean;
  disabled: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

export function GuestbookPagination({ label, page, hasMore, disabled, onPrevious, onNext }: Props) {
  return (
    <nav className="guestbook-pagination" aria-label={label}>
      <button type="button" disabled={disabled || page === 0} onClick={onPrevious}>
        上一页
      </button>
      <span>第 {page + 1} 页</span>
      <button type="button" disabled={disabled || !hasMore} onClick={onNext}>
        下一页
      </button>
    </nav>
  );
}
