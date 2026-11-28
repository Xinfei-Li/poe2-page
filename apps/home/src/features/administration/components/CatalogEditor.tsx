import { useState, type FormEvent } from 'react';
import {
  isUnlistedTool,
  type CatalogInput,
  type CatalogSite,
} from '../../../../shared/navigation-catalog';
import {
  serverScopes,
  serverScopeLabels,
  siteTopics,
  topicLabels,
  type SiteTopic,
} from '../../../../shared/navigation-taxonomy';

export type CatalogPrefill = Pick<CatalogInput, 'title' | 'url' | 'description' | 'language'>;
export interface CatalogDraft {
  key: string;
  site?: CatalogSite;
  prefill?: CatalogPrefill;
}

interface Props {
  draft: CatalogDraft;
  nextPosition: number;
  pending: boolean;
  error: string;
  onSave: (input: CatalogInput, id?: string) => Promise<boolean>;
  onClose: () => void;
}

export function CatalogEditor({ draft, nextPosition, pending, error, onSave, onClose }: Props) {
  const [validationError, setValidationError] = useState('');
  const [topics, setTopics] = useState<SiteTopic[]>(draft.site?.topics ?? []);
  const initial = draft.site ?? draft.prefill;
  const heading = draft.site ? '编辑公共卡片' : '新增公共卡片';
  const unlisted = Boolean(draft.site && isUnlistedTool(draft.site.id));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError('');
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').trim();
    const features = read('features')
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (features.length > 6 || features.some((value) => value.length > 50)) {
      setValidationError('功能要点最多 6 条，每条不超过 50 个字。');
      return;
    }
    const authorLabel = read('authorLabel');
    const artwork = read('artwork') as CatalogInput['artwork'];
    const input: CatalogInput = {
      title: read('title'),
      url: read('url'),
      description: read('description').replace(/\s*\r?\n\s*/g, ' '),
      language: read('language') as CatalogInput['language'],
      category: read('category'),
      mark: read('mark'),
      section: read('section') as CatalogInput['section'],
      position: draft.site?.position ?? nextPosition,
      hidden: form.get('visible') !== 'on',
      serverScope: read('serverScope') as CatalogInput['serverScope'],
      topics,
      ...(authorLabel ? { authorLabel } : {}),
      ...(features.length ? { features } : {}),
      ...(artwork ? { artwork } : {}),
    };
    if (await onSave(input, draft.site?.id)) onClose();
  }

  return (
    <section className="catalog-editor" aria-labelledby="catalog-editor-title">
      <h3 id="catalog-editor-title">{heading}</h3>
      <p>
        {unlisted
          ? '此工具入口已移至 xinfei.li。可维护保留记录，不能从这里重新公开。'
          : '保存后更新所有访客看到的公共目录。隐藏和删除不会修改访客浏览器中的收藏记录。'}
      </p>
      <form onSubmit={(event) => void submit(event)}>
        <fieldset disabled={pending} className="catalog-editor-fields">
          <label>
            网站名称
            <input
              name="title"
              required
              maxLength={60}
              defaultValue={initial?.title ?? ''}
              autoFocus
            />
          </label>
          <label>
            网站网址
            <input
              name="url"
              required
              maxLength={2048}
              defaultValue={initial?.url ?? ''}
              placeholder="https://example.com 或 /market/"
              inputMode="url"
              autoCapitalize="off"
              spellCheck={false}
            />
          </label>
          <label className="catalog-field-wide">
            简介
            <textarea
              name="description"
              maxLength={160}
              rows={2}
              defaultValue={initial?.description ?? ''}
            />
          </label>
          <label>
            网站语言
            <select name="language" defaultValue={initial?.language ?? 'zh-Hans'}>
              <option value="zh-Hant">繁体中文</option>
              <option value="zh-Hans">简体中文</option>
              <option value="en">English</option>
              <option value="all">多语言</option>
            </select>
          </label>
          <label>
            分类
            <input
              name="category"
              required
              maxLength={40}
              defaultValue={draft.site?.category ?? '社区网站'}
            />
          </label>
          <label>
            适用区服
            <select name="serverScope" defaultValue={draft.site?.serverScope ?? 'unknown'}>
              {serverScopes.map((scope) => (
                <option key={scope} value={scope}>
                  {serverScopeLabels[scope]}
                </option>
              ))}
            </select>
          </label>
          <fieldset
            className="catalog-topic-field catalog-field-wide"
            aria-describedby="catalog-topics-help"
          >
            <legend>网站用途</legend>
            <p id="catalog-topics-help">最多选择 6 项，已选择 {topics.length} 项。</p>
            <div className="catalog-topic-options">
              {siteTopics.map((topic) => {
                const selected = topics.includes(topic);
                return (
                  <label key={topic}>
                    <input
                      type="checkbox"
                      name="topics"
                      value={topic}
                      checked={selected}
                      disabled={!selected && topics.length >= 6}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setTopics((current) =>
                          checked
                            ? [...current, topic]
                            : current.filter((value) => value !== topic),
                        );
                      }}
                    />
                    {topicLabels[topic]}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <label>
            图标短字
            <input
              name="mark"
              required
              maxLength={8}
              defaultValue={draft.site?.mark ?? initial?.title.slice(0, 2) ?? '站'}
            />
          </label>
          <label>
            作者标注
            <input
              name="authorLabel"
              maxLength={60}
              defaultValue={draft.site?.authorLabel ?? ''}
              placeholder="选填，仅填写已核实作者"
            />
          </label>
          <label className="catalog-field-wide">
            功能要点
            <textarea
              name="features"
              rows={4}
              defaultValue={draft.site?.features?.join('\n') ?? ''}
              placeholder="每行一条，最多 6 条，每条 50 字以内"
            />
          </label>
          <label>
            插画
            <select name="artwork" defaultValue={draft.site?.artwork ?? ''}>
              <option value="">无</option>
              <option value="trade">市集</option>
              <option value="atlas">天赋</option>
              <option value="leveling">攻略</option>
              <option value="regex">正则</option>
            </select>
          </label>
          <label>
            所属目录
            <select name="section" defaultValue={draft.site?.section ?? 'websites'}>
              <option value="websites">常用网站</option>
              <option value="tools">工具目录</option>
            </select>
          </label>
          <label className="catalog-visible-checkbox catalog-field-wide">
            <input
              type="checkbox"
              name="visible"
              defaultChecked={!unlisted && !draft.site?.hidden}
              disabled={unlisted}
            />
            显示在公共目录
          </label>
        </fieldset>
        {(validationError || error) && (
          <p className="navigation-admin-error" role="alert">
            {validationError || error}
          </p>
        )}
        <div className="catalog-editor-actions">
          <button type="submit" disabled={pending}>
            {pending ? '正在保存…' : unlisted ? '保存记录' : '保存并发布'}
          </button>
          <button type="button" disabled={pending} onClick={onClose}>
            取消编辑
          </button>
        </div>
      </form>
    </section>
  );
}
