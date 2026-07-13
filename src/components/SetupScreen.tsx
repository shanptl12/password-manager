import { useState } from 'react';
import { useVault } from '../context/VaultContext';

// First-run screen shown when no vault exists in IndexedDB
// User must create a master password (minimum 4 characters, confirmed via match)
// The "cannot be recovered" warning is critical — no password reset mechanism exists
export default function SetupScreen() {
  const { setupVault } = useVault();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Client-side validation before calling the async setup
    if (password.length < 4) {
      setError('Password must be at least 4 characters');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }

    try {
      await setupVault(password);
    } catch {
      setError('Failed to create vault');
    }
  };

  return (
    <div className="screen setup-screen">
      <div className="setup-screen__icon">🛡️</div>
      <h1>Set Up Password Manager</h1>
      <p className="setup-screen__desc">Create a master password to encrypt your vault. You'll need it every time you log in.</p>
      <p className="warning">
        This password cannot be recovered. If you forget it, your data will be permanently lost.
      </p>
      <form onSubmit={handleSubmit}>
        <label>
          Master Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
        </label>
        <label>
          Confirm Password
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit">Create Vault</button>
      </form>
    </div>
  );
}
