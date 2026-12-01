import { Route, Routes } from 'react-router';
import { HomePage } from './components/HomePage';
import { NotFoundPage } from './components/NotFoundPage';
import { TeamArea } from './components/TeamArea';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/team/*" element={<TeamArea />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
