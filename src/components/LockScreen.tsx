import { useState } from 'react';
import { useVault } from '../context/VaultContext';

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

  const busy = loading || bioLoading;

  return (
    <div className="screen ios-center-screen">
      <div className="ios-center-screen__icon">🔐</div>
      <h1 className="ios-center-screen__title">Password Manager</h1>
      <p className="ios-center-screen__subtitle">Enter your master password to unlock</p>
      <form onSubmit={handleSubmit}>
        <div className="ios-input-group">
          <label>
            Master Password
            <input
              className={`ios-input ${error ? 'ios-input--error' : ''}`}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              disabled={busy}
            />
          </label>
        </div>
        {error && <div className="ios-alert ios-alert--error">{error}</div>}
        <button className="ios-btn-primary" type="submit" disabled={busy}>
          {loading ? 'Unlocking…' : 'Unlock'}
        </button>
      </form>
      {state.hasBiometric && (
        <button
          className="ios-btn-secondary"
          onClick={handleBiometric}
          disabled={busy}
          style={{ marginTop: 4 }}
        >
          {bioLoading ? 'Authenticating…' : 'Unlock with Face ID / Touch ID'}
        </button>
      )}
    </div>
  );
}
