import { Route, Routes } from 'react-router';
import { NotFoundPage } from './components/NotFoundPage';
import { TeamArea } from './components/TeamArea';
import { HomePage } from './website/HomePage';
import { ImprintPage } from './website/ImprintPage';
import { LocationPage } from './website/LocationPage';
import { PrivacyPage } from './website/PrivacyPage';
import { RoomsPage } from './website/RoomsPage';
import { SiteLayout } from './website/SiteLayout';

export function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/zimmer" element={<RoomsPage />} />
        <Route path="/lage" element={<LocationPage />} />
        <Route path="/impressum" element={<ImprintPage />} />
        <Route path="/datenschutz" element={<PrivacyPage />} />
      </Route>
      <Route path="/team/*" element={<TeamArea />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
