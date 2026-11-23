import { PageFeedback } from '@poe2-page/ui/page-feedback';

export function RouteLoading() {
  return <PageFeedback role="status">正在打开工具…</PageFeedback>;
}

export function RouteError() {
  return (
    <PageFeedback role="alert">
      <h1>工具暂时无法打开</h1>
      <p>请检查网络连接后重新加载，已保存的存档不会因此清除。</p>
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
      <h1>没有找到这个工具页面</h1>
      <a href="/market/">市集档案</a>
      <a href="/atlas/">异界天赋</a>
    </PageFeedback>
  );
}
