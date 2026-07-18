import { VaultProvider, useVault } from './context/VaultContext';
import { useAutoLock } from './hooks/useAutoLock';
import { useUpdatePrompt } from './hooks/useUpdatePrompt';
import SetupScreen from './components/SetupScreen';
import LockScreen from './components/LockScreen';
import VaultView from './components/VaultView';

function AppInner() {
  const { state, lockVault } = useVault();
  const { updateAvailable, reload } = useUpdatePrompt();

  useAutoLock(lockVault, state.status === 'unlocked');

  if (state.loading) return <div className="screen">Loading…</div>;

  return (
    <>
      {updateAvailable && (
        <div className="ios-update-banner">
          <span className="ios-update-banner__text">A new version is available</span>
          <button className="ios-update-banner__btn" onClick={reload}>
            Reload
          </button>
        </div>
      )}
      {(() => {
        switch (state.status) {
          case 'setup':
            return <SetupScreen />;
          case 'locked':
            return <LockScreen />;
          case 'unlocked':
            return <VaultView />;
        }
      })()}
    </>
  );
}

function App() {
  return (
    <VaultProvider>
      <AppInner />
    </VaultProvider>
  );
}

export default App;
