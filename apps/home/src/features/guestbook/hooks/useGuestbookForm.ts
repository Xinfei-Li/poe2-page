import { useRef, useState } from 'react';
import { guestbookInput } from '../../../../shared/guestbook';
import { submitGuestbook } from '../lib/guestbook-api';

export function useGuestbookForm() {
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const lock = useRef(false);

  async function submit() {
    if (lock.current) return;
    setError('');
    setNotice('');
    const input = guestbookInput({ name, content });
    if (!input) {
      setError('请填写 1–1000 字留言，称呼不超过 30 字。');
      return;
    }
    lock.current = true;
    setSending(true);
    try {
      await submitGuestbook(input);
      setContent('');
      setNotice('留言已提交，待站长审核后公开。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '留言提交失败，内容已保留，请重试。');
    } finally {
      lock.current = false;
      setSending(false);
    }
  }

  return { name, setName, content, setContent, sending, error, notice, submit };
}
