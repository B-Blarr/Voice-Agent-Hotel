import { Route, Routes } from 'react-router';
import { HomePage } from './components/HomePage';
import { TeamArea } from './components/TeamArea';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/team/*" element={<TeamArea />} />
      <Route path="*" element={<p className="p-6">Diese Seite gibt es nicht.</p>} />
    </Routes>
  );
}
