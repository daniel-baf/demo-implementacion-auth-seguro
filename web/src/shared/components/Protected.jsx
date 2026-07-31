import { Navigate } from 'react-router-dom';
import { getAccessToken, getUser } from '../api/session.js';

/**
 * Client-side routing guard. It only decides what to render — the real
 * enforcement lives in the API guards; this just avoids showing a dead screen.
 */
export default function Protected({ children, adminOnly = false }) {
  const token = getAccessToken();
  const user = getUser();
  if (!token) return <Navigate to="/login" replace />;
  if (adminOnly && user?.role !== 'admin') return <Navigate to="/elecciones" replace />;
  return children;
}
