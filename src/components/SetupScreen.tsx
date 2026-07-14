import { useState } from 'react';
import { useVault } from '../context/VaultContext';

export default function SetupScreen() {
  const { setupVault } = useVault();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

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
    <div className="screen ios-center-screen">
      <div className="ios-center-screen__icon">🛡️</div>
      <h1 className="ios-center-screen__title">Welcome</h1>
      <p className="ios-center-screen__subtitle">
        Create a master password to encrypt your vault. You'll need it every time you log in.
      </p>
      <div className="ios-alert ios-alert--warning">
        This password cannot be recovered. If you forget it, your data will be permanently lost.
      </div>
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
            />
          </label>
        </div>
        <div className="ios-input-group">
          <label>
            Confirm Password
            <input
              className={`ios-input ${error ? 'ios-input--error' : ''}`}
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
        </div>
        {error && <div className="ios-alert ios-alert--error">{error}</div>}
        <button className="ios-btn-primary" type="submit">
          Create Vault
        </button>
      </form>
    </div>
  );
}
