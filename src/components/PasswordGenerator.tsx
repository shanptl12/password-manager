import { useState } from 'react';

interface PasswordGeneratorProps {
  onGenerate: (password: string) => void;
}

// Generates random passwords with configurable length and character sets
// Uses crypto.getRandomValues for secure randomness
export default function PasswordGenerator({ onGenerate }: PasswordGeneratorProps) {
  const [length, setLength] = useState(20);
  const [useUpper, setUseUpper] = useState(true);
  const [useLower, setUseLower] = useState(true);
  const [useDigits, setUseDigits] = useState(true);
  const [useSymbols, setUseSymbols] = useState(false);

  const generate = () => {
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    const digits = '0123456789';
    const symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?';
    let chars = '';
    if (useUpper) chars += upper;
    if (useLower) chars += lower;
    if (useDigits) chars += digits;
    if (useSymbols) chars += symbols;

    if (!chars) return;

    const array = new Uint32Array(length);
    crypto.getRandomValues(array);
    let password = '';
    for (let i = 0; i < length; i++) {
      password += chars[array[i] % chars.length];
    }
    onGenerate(password);
  };

  return (
    <div className="password-generator">
      <div className="generator-row">
        <label>
          Length: {length}
          <input
            type="range"
            min={8}
            max={64}
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="generator-row generator-toggles">
        <label><input type="checkbox" checked={useUpper} onChange={(e) => setUseUpper(e.target.checked)} /> A-Z</label>
        <label><input type="checkbox" checked={useLower} onChange={(e) => setUseLower(e.target.checked)} /> a-z</label>
        <label><input type="checkbox" checked={useDigits} onChange={(e) => setUseDigits(e.target.checked)} /> 0-9</label>
        <label><input type="checkbox" checked={useSymbols} onChange={(e) => setUseSymbols(e.target.checked)} /> Symbols</label>
      </div>
      <button onClick={generate}>Generate</button>
    </div>
  );
}
