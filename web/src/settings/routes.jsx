import { Route } from 'react-router-dom';
import Protected from '../shared/components/Protected.jsx';
import Settings from './pages/Settings.jsx';

export const settingsRoutes = [
  <Route
    key="settings"
    path="/ajustes"
    element={
      <Protected>
        <Settings />
      </Protected>
    }
  />,
];
