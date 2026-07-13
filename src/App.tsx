import { VaultProvider, useVault } from './context/VaultContext';
import { useAutoLock } from './hooks/useAutoLock';
import SetupScreen from './components/SetupScreen';
import LockScreen from './components/LockScreen';
import VaultView from './components/VaultView';

// Inner component that consumes VaultContext to decide which screen to render
// This is nested inside VaultProvider so it has access to the context
function AppInner() {
  const { state, lockVault } = useVault();

  console.log(state)

  // Activate auto-lock only when the vault is unlocked
  useAutoLock(lockVault, state.status === 'unlocked');

  // Show a brief loading indicator while the async init check determines vault existence
  if (state.loading) return <div className="screen">Loading…</div>;

  // Route to the correct screen based on vault lifecycle state
  switch (state.status) {
    case 'setup':
      return <SetupScreen />;
    case 'locked':
      return <LockScreen />;
    case 'unlocked':
      return <VaultView />;
  }
}

// Root component: wraps the entire app in VaultProvider, which manages crypto+storage lifecycle
function App() {
  return (
    <VaultProvider>
      <AppInner />
    </VaultProvider>
  );
}

export default App;
