import React, { useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { api } from "@/lib/api";
import type { AlertItem, FestivalConfig } from "@/types/festival";
import { AppLayout } from "@/components/layout/AppLayout";
import { DashboardPage } from "@/pages/DashboardPage";
import { SchedulePage } from "@/pages/SchedulePage";
import { EventsPage } from "@/pages/EventsPage";
import { VenuesPage } from "@/pages/VenuesPage";
import { VolunteersPage } from "@/pages/VolunteersPage";
import { BudgetPage } from "@/pages/BudgetPage";
import { CrisisSimulatorPage } from "@/pages/CrisisSimulatorPage";
import { HistoryPage } from "@/pages/HistoryPage";
import { SettingsPage } from "@/pages/SettingsPage";

export default function App() {
  const [config, setConfig] = useState<FestivalConfig | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [chromeError, setChromeError] = useState<string | null>(null);

  const refreshChrome = useCallback(async () => {
    try {
      const [c, a] = await Promise.all([api.getConfig(), api.getAlerts()]);
      setConfig(c);
      setAlerts(a);
      setChromeError(null);
    } catch (error) {
      setChromeError(error instanceof Error ? error.message : "Unable to refresh festival status.");
    }
  }, []);

  useEffect(() => {
    refreshChrome();
  }, [refreshChrome]);

  const handleResolveAlert = async (id: number) => {
    try {
      await api.resolveAlert(id);
      await refreshChrome();
    } catch (error) {
      setChromeError(error instanceof Error ? error.message : "Unable to dismiss this alert.");
    }
  };

  return (
    <AppLayout
      config={config}
      alerts={alerts}
      chromeError={chromeError}
      onRetryChrome={refreshChrome}
      onResolveAlert={handleResolveAlert}
    >
      <Routes>
        <Route path="/" element={<DashboardPage onGlobalChange={refreshChrome} />} />
        <Route path="/schedule" element={<SchedulePage onGlobalChange={refreshChrome} />} />
        <Route path="/events" element={<EventsPage onGlobalChange={refreshChrome} />} />
        <Route path="/venues" element={<VenuesPage onGlobalChange={refreshChrome} />} />
        <Route path="/volunteers" element={<VolunteersPage onGlobalChange={refreshChrome} />} />
        <Route path="/budget" element={<BudgetPage />} />
        <Route path="/simulator" element={<CrisisSimulatorPage onGlobalChange={refreshChrome} />} />
        <Route path="/history" element={<HistoryPage onGlobalChange={refreshChrome} />} />
        <Route path="/settings" element={<SettingsPage onGlobalChange={refreshChrome} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  );
}
