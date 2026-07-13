import { useState } from 'react';
import { useVault } from '../context/VaultContext';

// Lock screen shown when a vault exists but is locked
// User enters their master password to unlock; only shows a generic "Incorrect password" on failure
// The loading state prevents double-submit while the async unlock is in progress
// A biometric unlock button appears when a wrapped key record exists in storage
export default function LockScreen() {
  const { state, unlockVault, unlockBiometric } = useVault();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await unlockVault(password);
    } catch {
      setError('Incorrect password');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometric = async () => {
    setError('');
    setBioLoading(true);
    try {
      await unlockBiometric();
    } catch {
      setError('Biometric unlock failed');
    } finally {
      setBioLoading(false);
    }
  };

  return (
    <div className="screen lock-screen">
      <div className="lock-screen__icon">🔐</div>
      <h1>Password Manager</h1>
      <p className="lock-screen__subtitle">Enter your master password to unlock</p>
      <form onSubmit={handleSubmit}>
        <label>
          Master Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            disabled={loading || bioLoading}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={loading || bioLoading}>
          {loading ? 'Unlocking…' : 'Unlock'}
        </button>
      </form>
      {state.hasBiometric && (
        <div className="lock-screen__biometric">
          <hr />
          <button
            className="btn-biometric"
            onClick={handleBiometric}
            disabled={loading || bioLoading}
          >
            {bioLoading ? 'Authenticating…' : 'Unlock with Face ID / Touch ID'}
          </button>
        </div>
      )}
    </div>
  );
}
