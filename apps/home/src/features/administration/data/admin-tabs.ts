export type AdminTab = 'catalog' | 'submissions' | 'analytics' | 'guestbook';
export const adminTabs: readonly { id: AdminTab; label: string }[] = [
  { id: 'catalog', label: '网站卡片' },
  { id: 'submissions', label: '用户推荐' },
  { id: 'analytics', label: '访问统计' },
  { id: 'guestbook', label: '留言管理' },
];
