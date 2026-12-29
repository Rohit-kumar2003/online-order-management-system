const MenuHeader = ({ name, tableNumber, searchQuery, onSearchChange }) => {
  return (
    <header className="sticky top-0 z-20 px-4 pt-3">
      <div className="max-w-3xl md:max-w-6xl mx-auto bg-white/60 backdrop-blur-md border border-white/40 shadow-sm rounded-2xl px-4 py-3 transition">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-xl font-bold text-gray-900">{name}</h1>
          <span className="text-xs font-semibold bg-amber-100/80 text-amber-800 px-2.5 py-1 rounded-full backdrop-blur-sm">
            Table {tableNumber}
          </span>
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search dishes..."
          className="w-full px-3.5 py-2 text-sm bg-white/70 border border-gray-200/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/70 placeholder:text-gray-500"
        />
      </div>
    </header>
  );
};

export default MenuHeader;