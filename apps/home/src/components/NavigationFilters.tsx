import { siteTopics, topicLabels } from '../../shared/navigation-taxonomy.ts';
import type { useDirectoryFilters } from '../hooks/useDirectoryFilters';
import { TopicIcon } from './TopicIcon';
import '../styles/navigation-filters.css';

export function NavigationFilters({
  filters,
}: {
  filters: ReturnType<typeof useDirectoryFilters>;
}) {
  return (
    <section className="navigation-filters" aria-label="筛选网站">
      <div className="filter-row">
        <span className="filter-label" id="scope-filter-label">
          区服
        </span>
        <div className="filter-options" role="group" aria-labelledby="scope-filter-label">
          {(
            [
              ['all', '全部区服'],
              ['china', '国服'],
              ['global', '国际服'],
              ['universal', '通用'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filters.scope === value}
              onClick={() => filters.setScope(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="filter-row">
        <span className="filter-label" id="topic-filter-label">
          用途
        </span>
        <div
          className="filter-options filter-topics"
          role="group"
          aria-labelledby="topic-filter-label"
        >
          {(['all', ...siteTopics] as const).map((topic) => {
            const label = topic === 'all' ? '全部用途' : topicLabels[topic];
            return (
              <button
                key={topic}
                type="button"
                aria-label={label}
                aria-pressed={filters.topic === topic}
                onClick={() => filters.setTopic(topic)}
              >
                <TopicIcon topic={topic} />
                {label}
                <span aria-hidden="true">{filters.counts[topic]}</span>
              </button>
            );
          })}
        </div>
      </div>
      {filters.active && (
        <div className="filter-feedback">
          <span role="status">
            找到 {filters.count} 个网站
            {['china', 'global'].includes(filters.scope) && ' · 含通用资源，请留意区服版本差异'}
          </span>
          <button type="button" onClick={filters.reset}>
            清除筛选
          </button>
        </div>
      )}
    </section>
  );
}
