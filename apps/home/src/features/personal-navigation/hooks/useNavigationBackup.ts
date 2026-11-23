import { useMemo, useRef, useState } from 'react';
import type { NavigationPreferences } from '../lib/navigation';
import type { Website } from '../../../types/navigation.ts';
import {
  downloadNavigationBackup,
  mergeNavigationBackup,
  navigationBackupMaxBytes,
  parseNavigationBackup,
  type NavigationBackup,
  type NavigationImportSummary,
} from '../lib/navigation-backup';

export interface NavigationBackupProps {
  preferences: NavigationPreferences;
  catalog: Website[];
  onImport: (backup: NavigationBackup) => NavigationImportSummary;
}

export function useNavigationBackup({ preferences, catalog, onImport }: NavigationBackupProps) {
  const [backup, setBackup] = useState<NavigationBackup | null>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reading, setReading] = useState(false);
  const request = useRef(0);
  const preview = useMemo(() => {
    if (!backup) return { summary: null, error: '' };
    try {
      return { summary: mergeNavigationBackup(preferences, backup, catalog).summary, error: '' };
    } catch (cause) {
      return { summary: null, error: (cause as Error).message };
    }
  }, [preferences, backup, catalog]);

  async function readFile(file: File | undefined) {
    const revision = ++request.current;
    setBackup(null);
    setNotice('');
    setError('');
    setFileName(file?.name ?? '');
    setReading(Boolean(file));
    if (!file) return;
    try {
      if (file.size > navigationBackupMaxBytes) throw new Error('备份文件不能超过 2 MB。');
      const parsed = parseNavigationBackup(await file.text());
      if (request.current === revision) setBackup(parsed);
    } catch (cause) {
      if (request.current === revision)
        setError(cause instanceof Error ? cause.message : '无法读取备份，请重新选择文件。');
    } finally {
      if (request.current === revision) setReading(false);
    }
  }

  function confirmImport() {
    if (!backup || !preview.summary) return;
    try {
      const result = onImport(backup);
      setError('');
      setBackup(null);
      setNotice(
        `合并完成：新增 ${result.addedWebsites} 个个人网站、${result.addedFavorites} 个收藏。`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，尚未导入，请重试。');
    }
  }

  function exportBackup() {
    try {
      downloadNavigationBackup(preferences);
      setError('');
      setNotice('个人导航备份已准备下载，请妥善保存。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '无法导出备份，请重试。');
    }
  }

  return {
    backup,
    fileName,
    reading,
    summary: preview.summary,
    error: error || preview.error,
    notice,
    readFile,
    confirmImport,
    exportBackup,
  };
}
