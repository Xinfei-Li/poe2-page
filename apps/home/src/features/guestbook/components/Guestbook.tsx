import { useGuestbook } from '../hooks/useGuestbook';
import { GuestbookForm } from './GuestbookForm';
import { GuestbookMessage } from './GuestbookMessage';
import { GuestbookPagination } from './GuestbookPagination';
import '../../../styles/guestbook.css';

export function Guestbook() {
  const state = useGuestbook();
  return (
    <section id="guestbook" className="guestbook" aria-labelledby="guestbook-title">
      <header className="guestbook-heading">
        <div>
          <h2 id="guestbook-title">留言板</h2>
          <p>想法、建议，或打个招呼。</p>
        </div>
        <button type="button" disabled={state.loading} onClick={state.refresh}>
          刷新留言
        </button>
      </header>
      <GuestbookForm />
      {state.error && (
        <p className="guestbook-error" role="alert">
          {state.error}
        </p>
      )}
      <div className="guestbook-notice" role="status">
        {state.loading ? '正在读取留言…' : ''}
      </div>
      <section className="guestbook-list" aria-label="公开留言" aria-busy={state.loading}>
        {!state.loading && !state.error && state.messages.length === 0 && (
          <p className="guestbook-empty">还没有公开留言。</p>
        )}
        {state.messages.map((message) => (
          <GuestbookMessage key={message.id} message={message} />
        ))}
      </section>
      <GuestbookPagination
        label="公开留言分页"
        page={state.page}
        hasMore={state.hasMore}
        disabled={state.loading}
        onPrevious={state.previousPage}
        onNext={state.nextPage}
      />
    </section>
  );
}
