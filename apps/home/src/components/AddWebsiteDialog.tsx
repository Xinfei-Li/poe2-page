import { useState, type FormEvent } from 'react';
import { languageNames, type SiteLanguage, type WebsiteInput } from '../lib/navigation';
import { NavigationDialog } from './NavigationDialog';

export function AddWebsiteDialog({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (site: WebsiteInput, favorite: boolean) => void;
}) {
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      onAdd(
        {
          title: String(data.get('title')),
          url: String(data.get('url')),
          description: String(data.get('description')),
          language: data.get('language') as SiteLanguage,
        },
        data.get('favorite') === 'on',
      );
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  return (
    <NavigationDialog title="新增网站" onClose={onClose}>
      <form onSubmit={submit} className="website-form">
        <label>
          网站名称
          <input name="title" required maxLength={60} placeholder="例如：我的 BD 工具" autoFocus />
        </label>
        <label>
          网站网址
          <input
            name="url"
            required
            maxLength={2000}
            placeholder="https://example.com"
            inputMode="url"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <label>
          网站语言
          <select name="language" defaultValue="zh-Hans">
            {Object.entries(languageNames).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          简介 <span>选填</span>
          <input name="description" maxLength={160} placeholder="一句话说明用途" />
        </label>
        <label className="checkbox-label">
          <input type="checkbox" name="favorite" defaultChecked />
          同时设为最爱
        </label>
        <p className="form-note">
          保存在当前浏览器。新增网站的信息会提交给站长查看，最爱列表不会上传。
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="quiet-button" onClick={onClose}>
            取消
          </button>
          <button className="primary-button" type="submit">
            添加网站
          </button>
        </footer>
      </form>
    </NavigationDialog>
  );
}
