import { useCallback, useEffect, useState } from 'react';
import type { CatalogPrefill } from '../components/CatalogEditor';
import type { NavigationSubmission } from '../lib/navigation-admin-api';
import { adminTabs, type AdminTab } from '../data/admin-tabs';

export function useNavigationAdministration() {
  const [activeTab, setActiveTab] = useState<AdminTab>('catalog');
  const [needsLogin, setNeedsLogin] = useState(false);
  const [guestbookOpened, setGuestbookOpened] = useState(false);
  const [prefill, setPrefill] = useState<CatalogPrefill | null>(null);
  const requireLogin = useCallback(() => setNeedsLogin(true), []);

  useEffect(() => {
    document.title = '站长管理 · Poe2.page';
  }, []);

  useEffect(() => {
    if (activeTab === 'guestbook') setGuestbookOpened(true);
  }, [activeTab]);

  function selectTab(value: string) {
    const tab = adminTabs.find((tab) => tab.id === value);
    if (tab) setActiveTab(tab.id);
  }

  function recommend(submission: NavigationSubmission) {
    setPrefill({
      title: submission.title,
      url: submission.url,
      description: submission.description,
      language: submission.language,
    });
    setActiveTab('catalog');
  }

  return { activeTab, selectTab, needsLogin, guestbookOpened, prefill, requireLogin, recommend };
}

export type NavigationAdministration = ReturnType<typeof useNavigationAdministration>;
