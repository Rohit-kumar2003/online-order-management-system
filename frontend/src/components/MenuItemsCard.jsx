import { useState } from "react";

const MenuItemCard = ({ item, quantity = 0, getQuantity, onAdd, onRemove }) => {
  const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
  const [selectedVariant, setSelectedVariant] = useState(
    hasVariants ? item.variants[0].label : null
  );

  const activeVariant = hasVariants
    ? item.variants.find((v) => v.label === selectedVariant) || item.variants[0]
    : null;

  const displayPrice = activeVariant ? activeVariant.price : item.base_price;

  // Agar MenuPage se getQuantity pass kiya hai toh variant-wise qty lo, warna normal quantity prop
  const currentQty = getQuantity
    ? getQuantity(item.id, selectedVariant)
    : quantity;

  const handleAddClick = () => onAdd(item.id, selectedVariant);
  const handleRemoveClick = () => onRemove(item.id, selectedVariant);

  return (
    <div className="w-full md:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.7rem)] bg-white border border-gray-200 rounded-xl p-4 flex items-start justify-between gap-4 md:flex-col-reverse md:p-0 md:overflow-hidden md:hover:shadow-md md:transition">
      {/* Info section: Phone par left, PC par bottom */}
      <div className="flex-1 flex flex-col justify-between md:w-full md:p-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                item.is_veg ? "bg-green-600" : "bg-red-600"
              }`}
            />
            <h3 className="font-semibold text-gray-900">{item.name}</h3>
          </div>
          <p className="text-xs text-gray-500 mb-2 line-clamp-2">
            {item.description}
          </p>

          {/* Half / Full Plate Badges */}
          {hasVariants && (
            <div className="flex flex-wrap gap-1.5 mb-3">
              {item.variants.map((v) => {
                const isSelected = selectedVariant === v.label;
                return (
                  <button
                    key={v.label}
                    type="button"
                    onClick={() => setSelectedVariant(v.label)}
                    className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border transition cursor-pointer ${
                      isSelected
                        ? "bg-orange-600 text-white border-orange-600"
                        : "bg-white text-gray-600 border-gray-300 hover:border-orange-400"
                    }`}
                  >
                    {v.label} • ₹{v.price}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Price + Add button (PC par bottom row mein ek saath dikhega) */}
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold text-gray-800 text-base">₹{displayPrice}</p>

          <div className="hidden md:block w-24">
            {currentQty === 0 ? (
              <button
                onClick={handleAddClick}
                className="w-full py-1.5 text-sm font-semibold text-orange-600 border border-orange-500 rounded-lg hover:bg-orange-50 cursor-pointer"
              >
                Add
              </button>
            ) : (
              <div className="w-full flex items-center justify-between border border-orange-500 rounded-lg px-2 py-1 bg-orange-50">
                <button
                  onClick={handleRemoveClick}
                  className="w-5 h-5 font-bold text-orange-600 cursor-pointer"
                >
                  -
                </button>
                <span className="text-sm font-semibold text-gray-900">
                  {currentQty}
                </span>
                <button
                  onClick={handleAddClick}
                  className="w-5 h-5 font-bold text-orange-600 cursor-pointer"
                >
                  +
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Image section: Phone par right (+ Add button), PC par full-width top banner */}
      <div className="flex flex-col items-center gap-2 w-24 shrink-0 md:w-full md:gap-0">
        {item.image_url ? (
          <img
            src={item.image_url}
            alt={item.name}
            className="w-24 h-20 object-cover rounded-lg border border-gray-100 md:w-full md:h-44 md:rounded-none md:border-0"
          />
        ) : (
          <div className="w-24 h-20 bg-gray-100 rounded-lg flex items-center justify-center text-xs text-gray-400 md:w-full md:h-44 md:rounded-none">
            No image
          </div>
        )}

        {/* Mobile Add Button (PC par hide ho jayega) */}
        <div className="w-full md:hidden">
          {currentQty === 0 ? (
            <button
              onClick={handleAddClick}
              className="w-full py-1 text-sm font-semibold text-orange-600 border border-orange-500 rounded-lg hover:bg-orange-50"
            >
              Add
            </button>
          ) : (
            <div className="w-full flex items-center justify-between border border-orange-500 rounded-lg px-2 py-1 bg-orange-50">
              <button
                onClick={handleRemoveClick}
                className="w-5 h-5 font-bold text-orange-600"
              >
                -
              </button>
              <span className="text-sm font-semibold text-gray-900">
                {currentQty}
              </span>
              <button
                onClick={handleAddClick}
                className="w-5 h-5 font-bold text-orange-600"
              >
                +
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MenuItemCard;