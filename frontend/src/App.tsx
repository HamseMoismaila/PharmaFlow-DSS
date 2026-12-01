import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/components/ui';
import { AppShell } from '@/components/layout/AppShell';
import ExecutiveOverview from '@/pages/ExecutiveOverview';
import DemandForecasting from '@/pages/DemandForecasting';
import InventoryManagement from '@/pages/InventoryManagement';
import ReplenishmentWorkbench from '@/pages/ReplenishmentWorkbench';
import ExpiryRiskMatrix from '@/pages/ExpiryRiskMatrix';
import SimulationStudio from '@/pages/SimulationStudio';
import DataManagement from '@/pages/DataManagement';
import SettingsPage from '@/pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<ExecutiveOverview />} />
            <Route path="/forecasting" element={<DemandForecasting />} />
            <Route path="/inventory" element={<InventoryManagement />} />
            <Route path="/replenishment" element={<ReplenishmentWorkbench />} />
            <Route path="/expiry" element={<ExpiryRiskMatrix />} />
            <Route path="/simulation" element={<SimulationStudio />} />
            <Route path="/data" element={<DataManagement />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </ToastProvider>
    </BrowserRouter>
  );
}
