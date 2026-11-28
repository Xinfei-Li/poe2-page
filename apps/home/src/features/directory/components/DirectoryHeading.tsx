import { Input } from '@poe2-page/ui/input';
import { NavigationIcon } from '../../../components/NavigationIcon';
import type { useDirectoryFilters } from '../hooks/useDirectoryFilters';

export function DirectoryHeading({ filters }: { filters: ReturnType<typeof useDirectoryFilters> }) {
  return (
    <div className="directory-heading">
      <div>
        <p className="directory-kicker">PATH OF EXILE II</p>
        <p className="directory-caption">你的流放之路，从这里出发。</p>
      </div>
      <label className="site-search">
        <NavigationIcon name="search" />
        <span className="sr-only">搜索网站</span>
        <Input
          type="search"
          placeholder="搜索网站或工具"
          value={filters.search}
          onChange={(event) => filters.setSearch(event.target.value)}
        />
      </label>
    </div>
  );
}
