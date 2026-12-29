import { useEffect, useState, useCallback } from "react";
import {
  fetchMenu,
  toggleMenuStock,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
} from "../api/menuApi";

const INITIAL_ITEM_STATE = {
  name: "",
  category: "",
  base_price: "",
  has_variants: false,
  half_price: "",
  full_price: "",
  description: "",
  image_url: "",
  is_veg: true,
  is_in_stock: true,
};

const MenuManagement = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [newItem, setNewItem] = useState(INITIAL_ITEM_STATE);

  const loadMenu = useCallback(async () => {
    try {
      const data = await fetchMenu();
      const list = Array.isArray(data) ? data : data.items || data.results || [];
      setItems(list);
      setError("");
    } catch (err) {
      console.error("Menu load failed:", err);
      setError("Menu items load nahi ho paye.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;

    const loadInitialMenu = async () => {
      try {
        const data = await fetchMenu();
        if (!isActive) return;
        const list = Array.isArray(data) ? data : data.items || data.results || [];
        setItems(list);
        setError("");
      } catch (err) {
        if (!isActive) return;
        console.error("Menu load failed:", err);
        setError("Menu items load nahi ho paye.");
      } finally {
        if (isActive) setLoading(false);
      }
    };

    loadInitialMenu();
    return () => {
      isActive = false;
    };
  }, []);

  const resetForm = () => {
    setNewItem(INITIAL_ITEM_STATE);
    setEditingId(null);
    setShowAddForm(false);
    setError("");
  };

  const handleToggleFormButton = () => {
    if (showAddForm) {
      resetForm();
    } else {
      setNewItem(INITIAL_ITEM_STATE);
      setEditingId(null);
      setShowAddForm(true);
    }
  };

  const handleEditClick = (item) => {
    const itemId = item.id || item._id;
    const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
    const halfVariant = hasVariants
      ? item.variants.find((v) => v.label?.toLowerCase() === "half")
      : null;
    const fullVariant = hasVariants
      ? item.variants.find((v) => v.label?.toLowerCase() === "full")
      : null;

    setNewItem({
      name: item.name || "",
      category: item.category || "",
      base_price: item.base_price ?? item.price ?? "",
      has_variants: hasVariants,
      half_price: halfVariant?.price ?? "",
      full_price: fullVariant?.price ?? "",
      description: item.description || "",
      image_url: item.image_url || item.image || "",
      is_veg: item.is_veg ?? true,
      is_in_stock: item.is_in_stock ?? item.is_available ?? true,
    });
    setEditingId(itemId);
    setShowAddForm(true);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleImageFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Sirf image file (JPG, PNG, WebP) select karo.");
      return;
    }

    if (file.size > 1024 * 1024) {
      setError("Image size 1 MB se chhota rakho (ya direct Image URL use karo).");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setError("");
      setNewItem((prev) => ({ ...prev, image_url: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleToggleStock = async (item) => {
    const itemId = item.id || item._id;
    const currentStatus = item.is_in_stock ?? item.is_available ?? true;
    try {
      setTogglingId(itemId);
      const updated = await toggleMenuStock(itemId, !currentStatus);
      setItems((prev) =>
        prev.map((i) =>
          (i.id || i._id) === itemId
            ? {
                ...i,
                is_in_stock: updated.is_in_stock ?? !currentStatus,
                is_available: updated.is_in_stock ?? !currentStatus,
              }
            : i
        )
      );
    } catch (err) {
      console.error("Stock toggle failed:", err);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteItem = async (item) => {
    const itemId = item.id || item._id;
    const confirmed = window.confirm(
      `Kya aap "${item.name}" ko menu se delete karna chahte ho?`
    );
    if (!confirmed) return;

    try {
      setDeletingId(itemId);
      setError("");
      await deleteMenuItem(itemId);
      setItems((prev) => prev.filter((i) => (i.id || i._id) !== itemId));
      if (editingId === itemId) resetForm();
    } catch (err) {
      console.error("Delete item failed:", err);
      setError("Item delete nahi ho paya.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!newItem.name.trim()) return;

    let basePrice;
    let variants = [];

    if (newItem.has_variants) {
      const half = Number(newItem.half_price);
      const full = Number(newItem.full_price);
      if (!half || !full) {
        setError("Half aur Full dono plate ke price enter karo.");
        return;
      }
      variants = [
        { label: "Half", price: half },
        { label: "Full", price: full },
      ];
      basePrice = half;
    } else {
      if (!newItem.base_price) {
        setError("Item price enter karo.");
        return;
      }
      basePrice = Number(newItem.base_price);
    }

    const payload = {
      name: newItem.name.trim(),
      category: newItem.category.trim() || "General",
      base_price: basePrice,
      variants,
      description: newItem.description.trim(),
      image_url: newItem.image_url.trim(),
      is_veg: newItem.is_veg,
      is_in_stock: newItem.is_in_stock,
    };

    try {
      setSubmitting(true);
      setError("");
      if (editingId) {
        await updateMenuItem(editingId, payload);
      } else {
        await createMenuItem(payload);
      }
      resetForm();
      await loadMenu();
    } catch (err) {
      console.error("Save item failed:", err);
      setError(
        editingId
          ? "Item update nahi ho paya. Required fields check karo."
          : "Item add nahi ho paya. Required fields check karo."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header Row */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Menu Management</h2>
          <p className="text-xs text-gray-500">
            Toggle availability, add new dishes, edit, or delete items
          </p>
        </div>
        <button
          onClick={handleToggleFormButton}
          className="px-3.5 py-1.5 text-xs font-semibold bg-orange-600 hover:bg-orange-700 text-white rounded-xl transition cursor-pointer"
        >
          {showAddForm ? "Cancel" : "+ Add Item"}
        </button>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Add / Edit Item Form */}
      {showAddForm && (
        <form
          onSubmit={handleSaveItem}
          className="bg-white rounded-2xl border border-gray-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <p className="sm:col-span-2 text-xs font-bold text-gray-700">
            {editingId ? "Edit Menu Item" : "Add New Menu Item"}
          </p>

          <input
            type="text"
            placeholder="Item Name *"
            value={newItem.name}
            onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
            required
            className="px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <input
            type="text"
            placeholder="Category (e.g. Starters)"
            value={newItem.category}
            onChange={(e) =>
              setNewItem({ ...newItem, category: e.target.value })
            }
            className="px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />

          {/* Variant Toggle & Checkboxes */}
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4 px-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newItem.has_variants}
                onChange={(e) =>
                  setNewItem({ ...newItem, has_variants: e.target.checked })
                }
                className="accent-orange-600"
              />
              Has Half / Full Plate
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newItem.is_veg}
                onChange={(e) =>
                  setNewItem({ ...newItem, is_veg: e.target.checked })
                }
                className="accent-green-600"
              />
              Veg
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newItem.is_in_stock}
                onChange={(e) =>
                  setNewItem({ ...newItem, is_in_stock: e.target.checked })
                }
                className="accent-orange-600"
              />
              Available Now
            </label>
          </div>

          {/* Conditional Pricing Inputs */}
          {newItem.has_variants ? (
            <>
              <input
                type="number"
                placeholder="Half Plate Price (₹) *"
                min="1"
                value={newItem.half_price}
                onChange={(e) =>
                  setNewItem({ ...newItem, half_price: e.target.value })
                }
                required
                className="px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <input
                type="number"
                placeholder="Full Plate Price (₹) *"
                min="1"
                value={newItem.full_price}
                onChange={(e) =>
                  setNewItem({ ...newItem, full_price: e.target.value })
                }
                required
                className="px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </>
          ) : (
            <input
              type="number"
              placeholder="Price (₹) *"
              min="1"
              value={newItem.base_price}
              onChange={(e) =>
                setNewItem({ ...newItem, base_price: e.target.value })
              }
              required
              className="sm:col-span-2 px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          )}

          <input
            type="text"
            placeholder="Short description (optional)"
            value={newItem.description}
            onChange={(e) =>
              setNewItem({ ...newItem, description: e.target.value })
            }
            className="sm:col-span-2 px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />

          {/* Image URL or File Upload */}
          <input
            type="text"
            placeholder="Image URL (optional — paste link)"
            value={newItem.image_url.startsWith("data:") ? "" : newItem.image_url}
            onChange={(e) =>
              setNewItem({ ...newItem, image_url: e.target.value })
            }
            className="px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <label className="px-3 py-2 text-xs font-medium text-gray-700 border border-dashed border-gray-300 rounded-xl flex items-center justify-center gap-2 cursor-pointer hover:border-orange-400">
            <span>Upload Image (max 1 MB)</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageFileChange}
              className="hidden"
            />
          </label>

          {/* Image Preview */}
          {newItem.image_url && (
            <div className="sm:col-span-2 flex items-center gap-3">
              <img
                src={newItem.image_url}
                alt="Preview"
                className="w-16 h-16 object-cover rounded-xl border border-gray-200"
              />
              <button
                type="button"
                onClick={() => setNewItem({ ...newItem, image_url: "" })}
                className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
              >
                Remove Image
              </button>
            </div>
          )}

          <div className="sm:col-span-2 flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2 bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
            >
              {submitting
                ? "Saving..."
                : editingId
                ? "Update Menu Item"
                : "Save Menu Item"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {/* Menu Items List */}
      {loading ? (
        <p className="text-center text-gray-500 py-8 text-sm">
          Loading menu items...
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map((item) => {
            const itemId = item.id || item._id;
            const isAvailable = item.is_in_stock ?? item.is_available ?? true;
            const isToggling = togglingId === itemId;
            const isDeleting = deletingId === itemId;
            const hasVariants =
              Array.isArray(item.variants) && item.variants.length > 0;
            const thumb = item.image_url || item.image;

            return (
              <div
                key={itemId}
                className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={item.name}
                      className="w-12 h-12 object-cover rounded-xl border border-gray-100 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center text-[10px] text-gray-400 shrink-0">
                      No Img
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-gray-900 truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {item.category || "General"}
                      {!hasVariants && ` • ₹${item.base_price ?? item.price ?? 0}`}
                    </p>

                    {hasVariants && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {item.variants.map((v) => (
                          <span
                            key={v.label}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200"
                          >
                            {v.label} ₹{v.price}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    onClick={() => handleToggleStock(item)}
                    disabled={isToggling || isDeleting}
                    className={`px-3 py-1 text-[11px] font-semibold rounded-xl whitespace-nowrap transition cursor-pointer disabled:opacity-50 ${
                      isAvailable
                        ? "bg-green-100 text-green-800 hover:bg-green-200"
                        : "bg-red-100 text-red-700 hover:bg-red-200"
                    }`}
                  >
                    {isToggling
                      ? "..."
                      : isAvailable
                      ? "In Stock"
                      : "Out of Stock"}
                  </button>
                  <button
                    onClick={() => handleEditClick(item)}
                    disabled={isDeleting || isToggling}
                    className="px-3 py-1 text-[11px] font-semibold rounded-xl bg-orange-50 text-orange-700 hover:bg-orange-100 transition cursor-pointer disabled:opacity-50"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDeleteItem(item)}
                    disabled={isDeleting || isToggling}
                    className="px-3 py-1 text-[11px] font-semibold rounded-xl bg-gray-100 text-gray-700 hover:bg-red-50 hover:text-red-700 transition cursor-pointer disabled:opacity-50"
                  >
                    {isDeleting ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MenuManagement;