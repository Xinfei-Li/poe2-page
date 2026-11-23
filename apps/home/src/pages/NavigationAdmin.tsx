import { NavigationAdminWorkspace } from '../features/administration/components/NavigationAdminWorkspace';
import { useNavigationAdministration } from '../features/administration/hooks/useNavigationAdministration';
import '../styles/navigation-admin.css';

export default function NavigationAdmin() {
  const state = useNavigationAdministration();
  return <NavigationAdminWorkspace state={state} />;
}
