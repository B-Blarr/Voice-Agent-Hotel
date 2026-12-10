import { Route, Routes } from 'react-router';
import { HomePage } from './components/HomePage';
import { NotFoundPage } from './components/NotFoundPage';
import { TeamArea } from './components/TeamArea';
import { ImprintPage } from './website/ImprintPage';
import { LocationPage } from './website/LocationPage';
import { PrivacyPage } from './website/PrivacyPage';
import { SiteLayout } from './website/SiteLayout';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route element={<SiteLayout />}>
        <Route path="/lage" element={<LocationPage />} />
        <Route path="/impressum" element={<ImprintPage />} />
        <Route path="/datenschutz" element={<PrivacyPage />} />
      </Route>
      <Route path="/team/*" element={<TeamArea />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
