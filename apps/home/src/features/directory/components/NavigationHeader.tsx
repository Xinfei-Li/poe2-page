import { Button } from '@poe2-page/ui/button';
import { Compass } from '../../../components/artwork/Compass';
import { NavigationIcon } from '../../../components/NavigationIcon';
import { CardSizeControl } from '../../personal-navigation/components/CardSizeControl';
import type { HomeDirectoryController } from '../hooks/useHomeDirectory';

export function NavigationHeader({ directory }: { directory: HomeDirectoryController }) {
  const { preferences, navigation, setDialog } = directory;
  return (
    <header className="navigation-header">
      <a className="navigation-brand" href="/" aria-label="Poe2.page 首页">
        <span className="brand-symbol">
          <Compass />
        </span>
        <h1>
          Poe2<span>.page</span>
        </h1>
      </a>
      <nav aria-label="主导航">
        <a href="#favorites">最爱</a>
        <a href="#websites">常用网站</a>
        {directory.sections.some((section) => section.id === 'tools') && (
          <a href="#tools">工具目录</a>
        )}
        <a href="#guestbook">留言板</a>
      </nav>
      <div className="header-actions">
        <CardSizeControl size={preferences.size} onSize={navigation.setSize} />
        <Button className="primary-button" onClick={() => setDialog('add')}>
          <NavigationIcon name="plus" />
          新增网站
        </Button>
      </div>
    </header>
  );
}
