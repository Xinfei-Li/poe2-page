import type { GuestbookMessage as Message } from '../../../../shared/guestbook';
import { guestbookTime } from '../lib/guestbook-api';

export function GuestbookMessage({ message }: { message: Message }) {
  return (
    <article
      className="guestbook-message"
      aria-label={`${message.name}的留言`}
      data-message-id={message.id}
    >
      <header className="guestbook-message-heading">
        <h3>{message.name}</h3>
        <time dateTime={new Date(message.createdAt).toISOString()}>
          {guestbookTime(message.createdAt)}
        </time>
      </header>
      <p className="guestbook-text">{message.content}</p>
      {message.reply && (
        <div className="guestbook-reply">
          <div className="guestbook-message-heading">
            <h4>站长回复</h4>
            {message.repliedAt !== null && (
              <time dateTime={new Date(message.repliedAt).toISOString()}>
                {guestbookTime(message.repliedAt)}
              </time>
            )}
          </div>
          <p className="guestbook-text">{message.reply}</p>
        </div>
      )}
    </article>
  );
}
