import { Button } from '@poe2-page/ui/button';
import { NavigationIcon } from '../../../components/NavigationIcon';
import type { HomeDirectoryController } from '../hooks/useHomeDirectory';

export function DirectoryNotices({ directory }: { directory: HomeDirectoryController }) {
  const { notice, catalog, navigation, pending } = directory;
  return (
    <>
      {notice && (
        <div className="navigation-notice" role="status" aria-label="导航操作提示">
          <span>{notice}</span>
          <Button
            className="icon-button"
            aria-label="关闭提示"
            onClick={() => navigation.setNotice('')}
          >
            <NavigationIcon name="close" />
          </Button>
        </div>
      )}
      {!catalog.loaded && catalog.loading && (
        <div className="navigation-notice" role="status" aria-label="网站目录加载状态">
          正在加载网站目录，你的个人网站仍可使用。
        </div>
      )}
      {catalog.isCached && catalog.cachedAt && (
        <div
          className="navigation-notice"
          role={catalog.error ? 'alert' : 'status'}
          aria-label={catalog.error ? '网站目录加载失败' : '网站目录缓存状态'}
        >
          <span>
            正在显示最近保存的目录（
            {new Date(catalog.cachedAt).toLocaleString('zh-CN', { hour12: false })}）
            {catalog.loading ? '，正在核对更新。' : '，网络恢复后可重试更新。'}
          </span>
          {catalog.error && (
            <Button className="quiet-button" onClick={catalog.refresh}>
              重试加载目录
            </Button>
          )}
        </div>
      )}
      {catalog.error && !catalog.isCached && (
        <div className="navigation-notice" role="alert" aria-label="网站目录加载失败">
          <span>
            {catalog.loaded
              ? '网站目录暂时无法更新，已保留上次加载的内容。'
              : '暂时无法读取网站目录，你的个人网站仍可使用。'}
          </span>
          <Button className="quiet-button" onClick={catalog.refresh}>
            重试加载目录
          </Button>
        </div>
      )}
      {pending > 0 && (
        <div className="pending-submissions" role="region" aria-label="待提交网站">
          <p>{pending} 个网站尚未提交给站长，已保存在此浏览器。</p>
          <Button
            className="quiet-button"
            disabled={navigation.sending}
            onClick={navigation.retrySubmissions}
          >
            {navigation.sending ? '正在提交…' : '重试提交'}
          </Button>
        </div>
      )}
    </>
  );
}
