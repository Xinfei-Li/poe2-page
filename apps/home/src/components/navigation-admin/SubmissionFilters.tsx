import type { SubmissionFilter } from '../../lib/navigation-admin-api';

const filters: readonly [SubmissionFilter, string][] = [
  ['pending', '待查看'],
  ['reviewed', '已查看'],
  ['dismissed', '已忽略'],
  ['all', '全部'],
];

interface Props {
  value: SubmissionFilter;
  disabled: boolean;
  onChange: (filter: SubmissionFilter) => void;
  onRefresh: () => void;
}

export function SubmissionFilters({ value, disabled, onChange, onRefresh }: Props) {
  return (
    <div className="submission-toolbar">
      <div className="submission-filters" role="group" aria-label="按记录状态筛选">
        {filters.map(([filter, label]) => (
          <button
            type="button"
            key={filter}
            aria-pressed={value === filter}
            disabled={disabled}
            onClick={() => onChange(filter)}
          >
            {label}
          </button>
        ))}
      </div>
      <button type="button" onClick={onRefresh} disabled={disabled}>
        刷新
      </button>
    </div>
  );
}
