import { Route, Routes } from 'react-router';
import { HomePage } from './components/HomePage';
import { TeamArea } from './components/TeamArea';

export function App() {
  return (
    <main>
      <h1 className="text-3xl font-bold">Hotel Elmblick</h1>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/team/*" element={<TeamArea />} />
        <Route path="*" element={<p>Diese Seite gibt es nicht.</p>} />
      </Routes>
    </main>
  );
}
