import { useState } from 'react';
import { useNavigationBackup, type NavigationBackupProps } from '../hooks/useNavigationBackup';
import { NavigationDialog } from '../../../components/NavigationDialog';
import '../../../styles/personal-navigation.css';

export function NavigationBackupControl(props: NavigationBackupProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="quiet-button navigation-backup-trigger"
        aria-label="我的导航备份"
        onClick={() => setOpen(true)}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6" />
        </svg>
        导航备份
      </button>
      {open && <BackupDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function BackupDialog({ onClose, ...props }: NavigationBackupProps & { onClose: () => void }) {
  const { preferences } = props;
  const state = useNavigationBackup(props);
  const { backup, summary } = state;

  return (
    <NavigationDialog title="我的导航备份" onClose={onClose}>
      <div className="navigation-backup">
        <p>收藏和个人网站保存在当前浏览器。导出后可在另一台设备的本站导入。</p>
        <section aria-labelledby="navigation-export-title">
          <h3 id="navigation-export-title">导出我的导航</h3>
          <p>
            {preferences.websites.length} 个个人网站 · {preferences.favorites.length} 个收藏。
            备份只包含个人导航及卡片大小，不含公共目录、后台数据或密码。
          </p>
          <button type="button" className="quiet-button" onClick={state.exportBackup}>
            导出我的导航
          </button>
        </section>
        <section aria-labelledby="navigation-import-title">
          <h3 id="navigation-import-title">导入并合并</h3>
          <p>保留现有网站、收藏和卡片大小。相同网址自动合并，导入的网站不会提交给站长。</p>
          <label className="navigation-backup-file">
            选择导航备份（JSON，最大 2 MB）
            <input
              type="file"
              accept=".json,application/json"
              onChange={(event) => {
                void state.readFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
          {state.reading && <p role="status">正在读取备份…</p>}
          {backup && summary && (
            <div className="navigation-import-summary" role="region" aria-label="导航导入预览">
              <p className="navigation-backup-filename">{state.fileName}</p>
              <p>导出时间：{new Date(backup.exportedAt).toLocaleString('zh-CN')}</p>
              <dl>
                <div>
                  <dt>新增个人网站</dt>
                  <dd>{summary.addedWebsites}</dd>
                </div>
                <div>
                  <dt>合并重复网址</dt>
                  <dd>{summary.mergedWebsites}</dd>
                </div>
                <div>
                  <dt>新增收藏</dt>
                  <dd>{summary.addedFavorites}</dd>
                </div>
              </dl>
              {summary.unavailableFavorites > 0 && (
                <p>
                  {summary.unavailableFavorites}{' '}
                  个公共收藏目前不在目录中，将保留编号，待目录可用后显示。
                </p>
              )}
              <p>确认后仅更新此浏览器的个人导航；已有网站的名称、简介和分类不变。</p>
              <button type="button" className="primary-button" onClick={state.confirmImport}>
                确认合并导入
              </button>
            </div>
          )}
        </section>
        {state.error && (
          <p className="form-error" role="alert">
            {state.error}
          </p>
        )}
        {state.notice && (
          <p className="navigation-backup-notice" role="status">
            {state.notice}
          </p>
        )}
      </div>
    </NavigationDialog>
  );
}
