import { createRoot } from 'react-dom/client';
import Home from './pages/Home';
import NavigationAdmin from './pages/NavigationAdmin';
import './styles/home.css';

createRoot(document.getElementById('root')!).render(
  window.location.pathname === '/market/navigation-admin' ? <NavigationAdmin /> : <Home />,
);
