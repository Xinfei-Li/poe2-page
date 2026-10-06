import { analyticsRanges } from '../../../shared/navigation-analytics.ts';
import { useNavigationAnalytics } from '../../hooks/useNavigationAnalytics';
import '../../styles/navigation-analytics.css';

export function NavigationAnalytics() {
  const analytics = useNavigationAnalytics();
  const { data } = analytics;
  const maxValue = Math.max(
    1,
    ...(data?.daily.flatMap((day) => [day.pageviews, day.clicks]) ?? []),
  );
  return (
    <section className="navigation-analytics" aria-label="统计概览">
      <div className="analytics-heading">
        <h2>访问统计</h2>
        <div className="analytics-actions">
          <div role="group" aria-label="统计时间范围" className="analytics-ranges">
            {analyticsRanges.map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={analytics.days === days}
                onClick={() => analytics.setDays(days)}
              >
                {days === 1 ? '今日' : `近${days}天`}
              </button>
            ))}
          </div>
          <button type="button" onClick={analytics.refresh} disabled={analytics.loading}>
            刷新统计
          </button>
        </div>
      </div>
      <p className="analytics-note">按 UTC 日期汇总。访问次数包含刷新，仅统计公共网站点击。</p>
      {analytics.loading && <p role="status">正在加载访问统计…</p>}
      {analytics.error && (
        <p className="navigation-admin-error" role="alert">
          {analytics.error}
        </p>
      )}
      {analytics.unauthorized && (
        <a
          className="navigation-admin-login-link"
          href="/market/login?next=/market/navigation-admin"
        >
          重新登录
        </a>
      )}
      {data && (
        <>
          <dl className="analytics-summary">
            {[
              ['首页访问', data.totalViews],
              ['网站点击', data.totalClicks],
              ['公开网站', data.publicSites],
              ['隐藏网站', data.hiddenSites],
              ['待处理推荐', data.pendingSubmissions],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{Number(value).toLocaleString('zh-CN')}</dd>
              </div>
            ))}
          </dl>
          <p className="analytics-note">
            {data.startDate} 至 {data.endDate}；网站数量和待处理推荐为当前状态。
          </p>
          <div className="analytics-columns">
            <div>
              <h3>每日趋势</h3>
              <div className="analytics-legend" aria-hidden="true">
                <span>首页访问</span>
                <span>网站点击</span>
              </div>
              <div className="analytics-chart" aria-hidden="true">
                {data.daily.map((day) => (
                  <div
                    key={day.date}
                    className="analytics-chart-day"
                    title={`${day.date}：访问 ${day.pageviews}，点击 ${day.clicks}`}
                  >
                    <div className="analytics-bars">
                      <span style={{ height: `${(day.pageviews / maxValue) * 100}%` }} />
                      <span style={{ height: `${(day.clicks / maxValue) * 100}%` }} />
                    </div>
                    <span>{day.date.slice(5)}</span>
                  </div>
                ))}
              </div>
              <details className="analytics-details">
                <summary>每日明细</summary>
                <table>
                  <caption>每日访问和点击次数（UTC）</caption>
                  <thead>
                    <tr>
                      <th scope="col">日期</th>
                      <th scope="col">首页访问</th>
                      <th scope="col">网站点击</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.daily.map((day) => (
                      <tr key={day.date}>
                        <th scope="row">{day.date}</th>
                        <td>{day.pageviews}</td>
                        <td>{day.clicks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </div>
            <div>
              <h3>
                网站点击排行 <span className="analytics-note">前 20 名</span>
              </h3>
              {data.topSites.length ? (
                <ol className="analytics-ranking">
                  {data.topSites.map((site) => (
                    <li key={site.id}>
                      <div>
                        {site.url ? (
                          <a href={site.url} target="_blank" rel="noreferrer">
                            {site.title}
                          </a>
                        ) : (
                          <span>{site.title}</span>
                        )}
                        {site.hidden && <small>已隐藏</small>}
                        {site.deleted && <small>保留历史点击</small>}
                      </div>
                      <strong aria-label={`${site.clicks} 次点击`}>
                        {site.clicks.toLocaleString('zh-CN')}
                      </strong>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="analytics-note">所选时间内暂无公共网站点击。</p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
