import { Route } from 'react-router-dom';
import Protected from '../shared/components/Protected.jsx';
import Admin from './pages/Admin.jsx';

export const adminRoutes = [
  <Route
    key="admin"
    path="/admin"
    element={
      <Protected adminOnly>
        <Admin />
      </Protected>
    }
  />,
];
