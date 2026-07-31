import { Route } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Enroll from './pages/Enroll.jsx';
import Recover from './pages/Recover.jsx';

/** Public routes: reaching them without a session is the whole point. */
export const authRoutes = [
  <Route key="login" path="/login" element={<Login />} />,
  <Route key="register" path="/registro" element={<Register />} />,
  <Route key="enroll" path="/enrolar" element={<Enroll />} />,
  <Route key="recover" path="/recuperar" element={<Recover />} />,
];
