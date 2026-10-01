import { createRoot } from 'react-dom/client';
import AtlasDirectory from './pages/AtlasDirectory';
import Directory from './pages/MarketDirectory';
import ArchiveApp from './pages/MarketEditor';
import './styles/directory.css';
import './styles/globals.css';
const isAtlas = location.pathname.replace(/\/$/, '') === '/atlas';
function openSharedAtlas() {
  if (isAtlas && location.hash.startsWith('#plan='))
    location.replace('/atlas/editor/' + location.hash);
}
openSharedAtlas();
if (isAtlas) window.addEventListener('hashchange', openSharedAtlas);
const App = isAtlas
  ? AtlasDirectory
  : location.pathname.replace(/\/$/, '') === '/market/editor'
    ? ArchiveApp
    : Directory;
createRoot(document.getElementById('root')!).render(
  <App loginHref={isAtlas ? '/market/login?next=/atlas/' : '/market/login'} />,
);
