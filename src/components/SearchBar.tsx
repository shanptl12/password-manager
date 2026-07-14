import { useVault } from '../context/VaultContext';

export default function SearchBar() {
  const { setSearchQuery } = useVault();

  return (
    <div className="ios-search">
      <span className="ios-search__icon">🔍</span>
      <input
        className="ios-search__input"
        type="search"
        placeholder="Search"
        onChange={(e) => setSearchQuery(e.target.value)}
      />
    </div>
  );
}
