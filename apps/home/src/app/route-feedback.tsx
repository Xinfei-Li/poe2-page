import { PageFeedback } from '@poe2-page/ui/page-feedback';

export function RouteLoading() {
  return <PageFeedback role="status">正在打开页面…</PageFeedback>;
}

export function RouteError() {
  return (
    <PageFeedback role="alert">
      <h1>页面暂时无法打开</h1>
      <p>请检查网络连接后重新加载，已保存的收藏不会因此清除。</p>
      <button type="button" onClick={() => window.location.reload()}>
        重新加载
      </button>
      <a href="/">返回首页</a>
    </PageFeedback>
  );
}

export function RouteNotFound() {
  return (
    <PageFeedback>
      <h1>没有找到这个页面</h1>
      <a href="/">返回首页</a>
    </PageFeedback>
  );
}
