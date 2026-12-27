import { Navigate, Route, Routes, useMatch } from 'react-router';
import { Shell } from './components/Shell.tsx';
import { Problem, Toaster } from './components/ui.tsx';
import { ApiError, LANDING, useMe } from './lib/api.ts';
import { DocumentPage, DocumentsPage } from './pages/Documents.tsx';
import { DashboardPage } from './pages/Dashboard.tsx';
import { DuePage } from './pages/Due.tsx';
import { MobilePage } from './pages/Mobile.tsx';
import { PackPage, PacksPage, PrintPack } from './pages/Packs.tsx';
import { ProgressPage } from './pages/Progress.tsx';
import { AircraftPage, PeoplePage } from './pages/Reference.tsx';
import { ReportsPage } from './pages/Reports.tsx';
import { ReviewPage } from './pages/Review.tsx';
import { SignIn } from './pages/SignIn.tsx';

/** /mobile only holds the phone. The app inside it does its own sign-in. */
export function App() { return useMatch('/mobile') ? <MobilePage /> : <Site />; }
function Site() {
  const { user, loading, error } = useMe();
  if (loading) return null;
  if (error && !(error instanceof ApiError && error.status === 401)) return <div className="grid h-full place-items-center"><Problem error={error} /></div>;
  if (!user) return <><SignIn /><Toaster /></>;
  return (
    <Routes>
      <Route path="/packs/:id/print" element={<PrintPack />} />
      <Route element={<Shell />}>
        <Route path="/dashboard" element={<DashboardPage />} /><Route path="/due" element={<DuePage />} /><Route path="/packs" element={<PacksPage />} /><Route path="/packs/:id" element={<PackPage />} />
        <Route path="/progress" element={<ProgressPage />} /><Route path="/documents" element={<DocumentsPage />} /><Route path="/documents/:id" element={<DocumentPage />} />
        <Route path="/review" element={<ReviewPage />} /><Route path="/reports" element={<ReportsPage />} /><Route path="/aircraft" element={<AircraftPage />} /><Route path="/people" element={<PeoplePage />} />
        <Route path="*" element={<Navigate to={LANDING} replace />} />
      </Route>
    </Routes>
  );
}
