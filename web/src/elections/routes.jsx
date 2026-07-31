import { Route } from 'react-router-dom';
import Protected from '../shared/components/Protected.jsx';
import Elections from './pages/Elections.jsx';

export const electionsRoutes = [
  <Route
    key="elections"
    path="/elecciones"
    element={
      <Protected>
        <Elections />
      </Protected>
    }
  />,
];
