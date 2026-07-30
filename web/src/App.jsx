import { Navigate, Route, Routes } from 'react-router-dom';
import { getAccessToken, getUser } from './api.js';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Enroll from './pages/Enroll.jsx';
import Recover from './pages/Recover.jsx';
import Elections from './pages/Elections.jsx';
import Settings from './pages/Settings.jsx';
import Admin from './pages/Admin.jsx';

function Protected({ children, adminOnly = false }) {
  const token = getAccessToken();
  const user = getUser();
  if (!token) return <Navigate to="/login" replace />;
  if (adminOnly && user?.role !== 'admin') return <Navigate to="/elecciones" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/registro" element={<Register />} />
      <Route path="/enrolar" element={<Enroll />} />
      <Route path="/recuperar" element={<Recover />} />
      <Route
        path="/elecciones"
        element={
          <Protected>
            <Elections />
          </Protected>
        }
      />
      <Route
        path="/ajustes"
        element={
          <Protected>
            <Settings />
          </Protected>
        }
      />
      <Route
        path="/admin"
        element={
          <Protected adminOnly>
            <Admin />
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/elecciones" replace />} />
    </Routes>
  );
}
