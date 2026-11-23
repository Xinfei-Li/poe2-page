import { useCallback, useEffect, useRef, useState } from 'react';
import {
  emptyPreferences,
  normalizeWebsite,
  navigationLimits,
  persistPreferences,
  readPreferences,
  STORAGE_KEY,
  type NavigationPreferences,
  type WebsiteInput,
} from '../lib/navigation';
import { type CardSize, type Website } from '../../../types/navigation.ts';
import { submitWebsite } from '../lib/submissions';
import {
  mergeNavigationBackup,
  type NavigationBackup,
  type NavigationImportSummary,
} from '../lib/navigation-backup';

export function useNavigation(catalog: Website[]) {
  const [notice, setNotice] = useState('');
  const [preferences, setPreferences] = useState(() => {
    try {
      return readPreferences(localStorage.getItem(STORAGE_KEY));
    } catch {
      return emptyPreferences();
    }
  });
  const current = useRef(preferences);
  const [sending, setSending] = useState(false);
  const save = useCallback((change: (value: NavigationPreferences) => NavigationPreferences) => {
    const next = change(current.current);
    try {
      persistPreferences(localStorage, next);
    } catch {
      throw new Error('浏览器无法保存，请检查存储空间或隐私设置。');
    }
    current.current = next;
    setPreferences(next);
  }, []);
  useEffect(() => {
    try {
      readPreferences(localStorage.getItem(STORAGE_KEY));
    } catch {
      setNotice('旧的网站存档无法读取，尚未修改原始数据。');
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      try {
        const next = readPreferences(event.newValue);
        current.current = next;
        setPreferences(next);
      } catch {
        setNotice('其他标签页的网站存档无法读取。');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const send = async (sites: Website[]) => {
    setSending(true);
    let failed = 0;
    for (const site of sites) {
      try {
        await submitWebsite(site);
        save((value) => ({
          ...value,
          websites: value.websites.map((item) =>
            item.id === site.id ? { ...item, submissionPending: false } : item,
          ),
        }));
      } catch {
        failed++;
      }
    }
    setSending(false);
    setNotice(
      failed
        ? '网站已保存在此浏览器。部分记录未送达站长，可在待提交网站区域重试。'
        : '网站已保存在此浏览器，并提交给站长查看。',
    );
  };
  const addWebsite = (input: WebsiteInput, favorite: boolean) => {
    const normalized = normalizeWebsite(input);
    if ([...catalog, ...current.current.websites].some((site) => site.url === normalized.url))
      throw new Error('这个网站已在目录中，可以直接点击星标设为最爱。');
    if (current.current.websites.length >= navigationLimits.websites)
      throw new Error(
        `此浏览器最多保存 ${navigationLimits.websites} 个自定义网站，请先删除不再使用的网站。`,
      );
    if (favorite && current.current.favorites.length >= navigationLimits.favorites)
      throw new Error(`此浏览器最多保存 ${navigationLimits.favorites} 个收藏，请先整理现有收藏。`);
    const site: Website = {
      ...normalized,
      id: `custom:${crypto.randomUUID()}`,
      mark: normalized.title.slice(0, 2),
      category: '我的网站',
      custom: true,
      submissionPending: true,
    };
    save((value) => ({
      ...value,
      websites: [...value.websites, site],
      favorites: favorite ? [...value.favorites, site.id] : value.favorites,
    }));
    setNotice('网站已保存在此浏览器，正在提交给站长查看。');
    void send([site]);
  };
  const toggleFavorite = (id: string) => {
    try {
      if (
        !current.current.favorites.includes(id) &&
        current.current.favorites.length >= navigationLimits.favorites
      )
        throw new Error(
          `此浏览器最多保存 ${navigationLimits.favorites} 个收藏，请先整理现有收藏。`,
        );
      save((value) => ({
        ...value,
        favorites: value.favorites.includes(id)
          ? value.favorites.filter((item) => item !== id)
          : [...value.favorites, id],
      }));
    } catch (error) {
      setNotice((error as Error).message);
    }
  };
  const removeWebsite = (id: string) => {
    try {
      save((value) => ({
        ...value,
        websites: value.websites.filter((site) => site.id !== id),
        favorites: value.favorites.filter((item) => item !== id),
      }));
      setNotice('已从此浏览器移除。此前提交给站长的记录仍保留。');
    } catch (error) {
      setNotice((error as Error).message);
    }
  };
  const setSize = (size: CardSize) => {
    try {
      save((value) => ({ ...value, size }));
    } catch (error) {
      setNotice((error as Error).message);
    }
  };
  const importBackup = (backup: NavigationBackup): NavigationImportSummary => {
    let summary!: NavigationImportSummary;
    save((value) => {
      const merged = mergeNavigationBackup(value, backup, catalog);
      summary = merged.summary;
      return merged.preferences;
    });
    setNotice(
      `已合并导入 ${summary.addedWebsites} 个个人网站、${summary.addedFavorites} 个收藏，仅保存在此浏览器。`,
    );
    return summary;
  };
  return {
    preferences,
    notice,
    setNotice,
    sending,
    addWebsite,
    toggleFavorite,
    removeWebsite,
    setSize,
    importBackup,
    retrySubmissions: () =>
      void send(current.current.websites.filter((site) => site.submissionPending)),
  };
}
