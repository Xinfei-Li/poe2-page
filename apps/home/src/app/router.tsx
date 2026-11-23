import { createBrowserRouter } from 'react-router';
import { RouteError, RouteLoading, RouteNotFound } from './route-feedback';

const loadHome = async () => ({ Component: (await import('../pages/Home')).default });

// Authentication for /admin remains in the Worker, before this bundle is served.
export const router = createBrowserRouter([
  {
    ErrorBoundary: RouteError,
    HydrateFallback: RouteLoading,
    children: [
      {
        path: '/',
        lazy: loadHome,
      },
      { path: '/index.html', lazy: loadHome },
      {
        path: '/admin',
        lazy: async () => ({ Component: (await import('../pages/NavigationAdmin')).default }),
      },
      { path: '*', Component: RouteNotFound },
    ],
  },
]);
