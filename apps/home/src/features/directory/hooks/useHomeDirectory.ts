import { buildDirectorySections } from '../lib/directory-sections';
import { useEffect, useState } from 'react';
import { useNavigation } from '../../personal-navigation/hooks/useNavigation';
import { trackPageView } from '../../analytics/lib/navigation-analytics';
import type { Website } from '../../../types/navigation';
import { useWebsiteCatalog } from './useWebsiteCatalog';
import { useDirectoryFilters } from './useDirectoryFilters';

export function useHomeDirectory() {
  useEffect(() => trackPageView(), []);
  const catalog = useWebsiteCatalog();
  const navigation = useNavigation(catalog.sites);
  const { preferences, notice } = navigation;
  const [dialog, setDialog] = useState<'add' | null>(null);
  const [removing, setRemoving] = useState<Website | null>(null);
  const pending = preferences.websites.filter((site) => site.submissionPending).length;
  const allWebsites: Website[] = [...catalog.sites, ...preferences.websites];
  const filters = useDirectoryFilters(allWebsites);
  const sections = buildDirectorySections(
    catalog.sites,
    preferences.websites,
    preferences.favorites,
  );
  return {
    catalog,
    navigation,
    preferences,
    notice,
    dialog,
    setDialog,
    removing,
    setRemoving,
    pending,
    filters,
    sections,
  };
}

export type HomeDirectoryController = ReturnType<typeof useHomeDirectory>;
