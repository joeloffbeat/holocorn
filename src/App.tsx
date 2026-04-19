import { useState } from 'react';
import AppShell from './components/AppShell';
import PersonListView from './views/PersonListView';
import FamilyTreeView from './views/FamilyTreeView';
import GedcomImportView from './views/GedcomImportView';
import TransmissionsView from './views/TransmissionsView';
import LivingNetworkView from './views/LivingNetworkView';
import PulseMonitorView from './views/PulseMonitorView';
import HistoricalRecordsView from './views/HistoricalRecordsView';
import TimelineView from './views/TimelineView';
import SettingsView from './views/SettingsView';

export type ViewName = 'forest' | 'tree' | 'gedcom' | 'transmissions' | 'network' | 'pulse' | 'records' | 'timeline' | 'settings';

export default function App() {
  const [activeView, setActiveView] = useState<ViewName>('forest');

  return (
    <AppShell activeView={activeView} onNavigate={setActiveView}>
      {activeView === 'forest' && <PersonListView />}
      {activeView === 'tree' && <FamilyTreeView />}
      {activeView === 'gedcom' && <GedcomImportView />}
      {activeView === 'transmissions' && <TransmissionsView />}
      {activeView === 'network' && <LivingNetworkView />}
      {activeView === 'pulse' && <PulseMonitorView />}
      {activeView === 'records' && <HistoricalRecordsView />}
      {activeView === 'timeline' && <TimelineView />}
      {activeView === 'settings' && <SettingsView />}
    </AppShell>
  );
}
