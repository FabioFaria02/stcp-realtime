import { lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from './App';
import { HomePage } from './pages/Home';
import { StopPage } from './pages/Stop';
import { SearchPage } from './pages/Search';
import { TripPage } from './pages/Trip';
import { NotFound } from './pages/NotFound';
import { ErrorPage } from './pages/ErrorPage';
import { AlertsPage, AlertDetailPage } from './pages/Alerts';

const LinesPage = lazy(() => import('./pages/Lines'));
const LinePage = lazy(() => import('./pages/Line'));
const PlannerPage = lazy(() => import('./pages/Planner'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const PlaceEditPage = lazy(() => import('./pages/PlaceEdit'));

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <AppShell />,
      errorElement: <ErrorPage />,
      children: [
        { index: true, element: <HomePage /> },
        { path: 'search', element: <SearchPage /> },
        { path: 'stop/:id', element: <StopPage /> },
        { path: 'lines', element: <LinesPage /> },
        { path: 'line/:id', element: <LinePage /> },
        { path: 'trip/:key', element: <TripPage /> },
        { path: 'plan', element: <PlannerPage /> },
        { path: 'settings', element: <SettingsPage /> },
        { path: 'alerts', element: <AlertsPage /> },
        { path: 'place/:kind', element: <PlaceEditPage /> },
        { path: 'alerts/:id', element: <AlertDetailPage /> },
        { path: '*', element: <NotFound /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
);
