const CartBar = ({ totalItems, totalPrice, onViewCart }) => {
  if (totalItems === 0) return null;

  return (
    <div className="fixed bottom-4 left-0 right-0 px-4">
      <div className="max-w-3xl mx-auto bg-orange-600 text-white rounded-xl px-5 py-3 flex items-center justify-between shadow-lg">
        <div>
          <p className="text-xs opacity-90">{totalItems} item(s)</p>
          <p className="font-bold text-base">₹{totalPrice}</p>
        </div>

        <button
          onClick={onViewCart}
          className="bg-white text-orange-600 font-semibold text-sm px-4 py-2 rounded-lg hover:bg-orange-50"
        >
          View Order →
        </button>
      </div>
    </div>
  );
};

export default CartBar;