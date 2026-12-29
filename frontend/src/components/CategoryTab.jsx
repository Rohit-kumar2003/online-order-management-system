
const CategoryTab = ({ categories, activeCategory, onSelect }) => {
  return (
    <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
        {categories.map((cat) => {
            const isActive = activeCategory === cat;
            return(
                <button 
                key={cat}
                onClick={() => onSelect(cat)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap
                    transition ${
                        isActive ? "bg-orange-500 text-white"
                        : "bg-white text-gray-700 border=gray-200 hover:bg-gray-50"
                    }`}
                >
                    {cat}
                </button>
            )}
        )}
    </div>
  );
};

export default CategoryTab;
