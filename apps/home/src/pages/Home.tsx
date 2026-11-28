import { NavigationFooter } from '../components/NavigationFooter';
import { DirectoryHeading } from '../features/directory/components/DirectoryHeading';
import { DirectoryNotices } from '../features/directory/components/DirectoryNotices';
import { DirectorySections } from '../features/directory/components/DirectorySections';
import { NavigationFilters } from '../features/directory/components/NavigationFilters';
import { NavigationHeader } from '../features/directory/components/NavigationHeader';
import { useHomeDirectory } from '../features/directory/hooks/useHomeDirectory';
import { Guestbook } from '../features/guestbook/components/Guestbook';
import { PersonalWebsiteDialogs } from '../features/personal-navigation/components/PersonalWebsiteDialogs';

export default function Home() {
  const directory = useHomeDirectory();
  return (
    <>
      <a className="skip-link" href="#favorites">
        跳转到网站导航
      </a>
      <NavigationHeader directory={directory} />
      <main className="navigation-shell" data-card-size={directory.preferences.size}>
        <DirectoryHeading filters={directory.filters} />
        <NavigationFilters filters={directory.filters} />
        <DirectoryNotices directory={directory} />
        <DirectorySections directory={directory} />
        <Guestbook />
        <NavigationFooter />
      </main>
      <PersonalWebsiteDialogs
        dialog={directory.dialog}
        setDialog={directory.setDialog}
        removing={directory.removing}
        setRemoving={directory.setRemoving}
        navigation={directory.navigation}
      />
    </>
  );
}
