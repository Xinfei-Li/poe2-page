import { useCallback, useEffect, useRef, useState } from 'react';
import {
  compareCatalogSites,
  type CatalogInput,
  type CatalogSite,
} from '../../../../shared/navigation-catalog';
import {
  CatalogAdminError,
  deleteCatalogSite,
  editableCatalogInput,
  listCatalogSites,
  reorderCatalogSites,
  saveCatalogSite,
} from '../lib/catalog-admin-api';
import { downloadCatalogBackup } from '../lib/catalog-backup';

function ordered(sites: CatalogSite[]) {
  return [...sites].sort(compareCatalogSites);
}

export function useCatalogAdmin(onUnauthorized: () => void) {
  const [sites, setSites] = useState<CatalogSite[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const locked = useRef(false);

  const handleError = useCallback(
    (reason: unknown) => {
      if (reason instanceof CatalogAdminError && [401, 403].includes(reason.status)) {
        setSites([]);
        onUnauthorized();
      }
      setError(reason instanceof Error ? reason.message : '操作失败，请检查网络后重试。');
    },
    [onUnauthorized],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listCatalogSites(controller.signal)
      .then(({ sites: result }) => {
        if (!controller.signal.aborted) {
          setSites(ordered(result));
          setLoaded(true);
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) handleError(reason);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision, handleError]);

  async function mutate(action: () => Promise<void>, message: string): Promise<boolean> {
    if (locked.current || loading) return false;
    locked.current = true;
    setPending(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
      return true;
    } catch (reason) {
      handleError(reason);
      return false;
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  function save(input: CatalogInput, id?: string) {
    return mutate(
      async () => {
        const { site } = await saveCatalogSite(input, id);
        setSites((value) => ordered([...value.filter((item) => item.id !== site.id), site]));
      },
      input.hidden ? '已保存。卡片当前隐藏。' : '已保存并发布到公共目录。',
    );
  }

  function remove(id: string) {
    return mutate(async () => {
      await deleteCatalogSite(id);
      setSites((value) => value.filter((site) => site.id !== id));
    }, '公共卡片已删除。访客浏览器中的收藏记录不变。');
  }

  function toggleHidden(site: CatalogSite) {
    return mutate(
      async () => {
        const { site: updated } = await saveCatalogSite(
          { ...editableCatalogInput(site), hidden: !site.hidden },
          site.id,
        );
        setSites((value) =>
          ordered(value.map((item) => (item.id === updated.id ? updated : item))),
        );
      },
      site.hidden ? '卡片已显示在公共目录。' : '卡片已隐藏。访客浏览器中的收藏记录不变。',
    );
  }

  function move(id: string, direction: -1 | 1) {
    const selected = sites.find((site) => site.id === id);
    if (!selected) return Promise.resolve(false);
    const siblings = sites.filter((site) => site.section === selected.section);
    const neighbor = siblings[siblings.findIndex((site) => site.id === id) + direction];
    if (!neighbor) return Promise.resolve(false);
    const ids = sites.map((site) => site.id);
    const from = ids.indexOf(id);
    const to = ids.indexOf(neighbor.id);
    [ids[from], ids[to]] = [ids[to], ids[from]];
    return mutate(async () => {
      const { sites: result } = await reorderCatalogSites(ids);
      setSites(ordered(result));
    }, '卡片顺序已更新。');
  }

  return {
    sites,
    loading,
    loaded,
    pending,
    error,
    notice,
    save,
    remove,
    toggleHidden,
    move,
    exportBackup: () => {
      if (!loaded || loading || locked.current) return;
      setError('');
      setNotice('');
      try {
        downloadCatalogBackup(sites);
        setNotice('目录备份已准备下载。');
      } catch {
        setError('无法生成目录备份，请重试。');
      }
    },
    refresh: () => {
      setNotice('');
      setRevision((value) => value + 1);
    },
    clearFeedback: () => {
      setError('');
      setNotice('');
    },
  };
}
