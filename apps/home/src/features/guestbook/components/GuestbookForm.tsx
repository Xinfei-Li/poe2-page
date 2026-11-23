import { Textarea } from '@poe2-page/ui/textarea';
import { Button } from '@poe2-page/ui/button';
import { Input } from '@poe2-page/ui/input';
import { guestbookLimits } from '../../../../shared/guestbook';
import { useGuestbookForm } from '../hooks/useGuestbookForm';

export function GuestbookForm() {
  const state = useGuestbookForm();
  return (
    <form
      className="guestbook-form"
      aria-label="发表留言"
      onSubmit={(event) => {
        event.preventDefault();
        void state.submit();
      }}
    >
      <div className="guestbook-form-heading">
        <h3>写下留言</h3>
        <p id="guestbook-form-help">审核后公开，请勿填写联系方式等私人信息。</p>
      </div>
      <label htmlFor="guestbook-name">称呼（选填）</label>
      <Input
        id="guestbook-name"
        name="name"
        autoComplete="nickname"
        maxLength={guestbookLimits.name}
        value={state.name}
        disabled={state.sending}
        placeholder="访客"
        onChange={(event) => state.setName(event.target.value)}
      />
      <label htmlFor="guestbook-content">留言内容</label>
      <Textarea
        id="guestbook-content"
        name="content"
        required
        rows={4}
        maxLength={guestbookLimits.content}
        value={state.content}
        disabled={state.sending}
        aria-describedby="guestbook-form-help guestbook-content-count"
        onChange={(event) => state.setContent(event.target.value)}
      />
      <div className="guestbook-form-actions">
        <span id="guestbook-content-count">
          {state.content.length} / {guestbookLimits.content}
        </span>
        <Button type="submit" disabled={state.sending || !state.content.trim()}>
          {state.sending ? '正在提交…' : '提交留言'}
        </Button>
      </div>
      {state.error && (
        <p className="guestbook-error" role="alert">
          {state.error}
        </p>
      )}
      <p className="guestbook-notice" role="status">
        {state.notice}
      </p>
    </form>
  );
}
