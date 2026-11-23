import { Button } from '@poe2-page/ui/button';
import { Input } from '@poe2-page/ui/input';
import { useState, type FormEvent } from 'react';
import { type WebsiteInput } from '../lib/navigation';
import { languageNames, type SiteLanguage } from '../../../types/navigation.ts';
import { NavigationDialog } from '../../../components/NavigationDialog';
import {
  serverScopes,
  serverScopeLabels,
  siteTopics,
  topicLabels,
  type ServerScope,
  type SiteTopic,
} from '../../../../shared/navigation-taxonomy.ts';
import '../../../styles/personal-navigation.css';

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
          serverScope: data.get('serverScope') as ServerScope,
          topics: data.getAll('topics') as SiteTopic[],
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
          <Input name="title" required maxLength={60} placeholder="例如：我的 BD 工具" autoFocus />
        </label>
        <label>
          网站网址
          <Input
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
          <Input name="description" maxLength={160} placeholder="一句话说明用途" />
        </label>
        <label>
          适用区服 <span>选填</span>
          <select name="serverScope" defaultValue="unknown">
            {serverScopes.map((scope) => (
              <option key={scope} value={scope}>
                {scope === 'unknown' ? '暂不分类' : serverScopeLabels[scope]}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="personal-website-topics">
          <legend>网站用途（选填，可多选）</legend>
          <div>
            {siteTopics.map((topic) => (
              <label key={topic}>
                <input type="checkbox" name="topics" value={topic} />
                {topicLabels[topic]}
              </label>
            ))}
          </div>
          <p>区服和用途仅保存在此浏览器，用于筛选我的网站。</p>
        </fieldset>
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
          <Button type="button" className="quiet-button" onClick={onClose}>
            取消
          </Button>
          <Button className="primary-button" type="submit">
            添加网站
          </Button>
        </footer>
      </form>
    </NavigationDialog>
  );
}
