const CartDrawer = ({
  isOpen,
  onClose,
  cartItems,
  onAdd,
  onRemove,
  onPlaceOrder,
  isSubmitting,
  customerName,
  onCustomerNameChange,
  customerPhone,
  onCustomerPhoneChange,
  orderMode = "TAKEAWAY",
  canToggleOrderMode = false,
  onOrderModeChange,
  gstRate = 0,
  paymentMethod = "CASH_COUNTER",
  onPaymentMethodChange,
  onlinePaymentEnabled = false,
}) => {
  if (!isOpen) return null;

  const isTakeaway = orderMode === "TAKEAWAY";
  const getPrice = (item) => Number(item.unitPrice ?? item.base_price ?? 0);

  const subtotal = cartItems.reduce(
    (sum, item) => sum + getPrice(item) * item.quantity,
    0
  );
  const gst = Number(((subtotal * Number(gstRate)) / 100).toFixed(2));
  const total = Number((subtotal + gst).toFixed(2));

  const effectivePaymentMethod = onlinePaymentEnabled
    ? paymentMethod
    : "CASH_COUNTER";

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      {/* Backdrop click to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Centered Popup Card */}
      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900">Your Order</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-800 text-xl font-bold px-2 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Order Mode: Dine-In / Takeaway */}
        <div className="px-5 pt-3">
          {canToggleOrderMode && onOrderModeChange ? (
            <div className="flex bg-gray-100 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => onOrderModeChange("DINE_IN")}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  !isTakeaway
                    ? "bg-orange-600 text-white shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Dine-In
              </button>
              <button
                type="button"
                onClick={() => onOrderModeChange("TAKEAWAY")}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  isTakeaway
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Takeaway (Parcel)
              </button>
            </div>
          ) : (
            <div className="px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-xl text-xs font-semibold text-blue-700 text-center">
              Order Mode: Takeaway (Pickup at Counter)
            </div>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
          {cartItems.length === 0 ? (
            <p className="text-center text-gray-500 text-sm py-8">
              Your cart is empty.
            </p>
          ) : (
            cartItems.map((item) => {
              const price = getPrice(item);
              const isVeg = item.is_veg ?? item.isVeg ?? true;

              return (
                <div
                  key={item.cartKey || item.id}
                  className="flex items-center justify-between gap-3 border-b border-gray-100 pb-3"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isVeg ? "bg-green-600" : "bg-red-600"
                        }`}
                      />
                      <p className="text-sm font-semibold text-gray-900">
                        {item.name}
                      </p>
                      {item.variantLabel && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
                          {item.variantLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      ₹{price} × {item.quantity} = ₹{price * item.quantity}
                    </p>
                  </div>

                  {/* Quantity Controls */}
                  <div className="flex items-center gap-2 border border-orange-500 rounded-lg px-2 py-0.5 bg-orange-50">
                    <button
                      onClick={() => onRemove(item.id, item.variantLabel)}
                      className="w-5 h-5 font-bold text-orange-600 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="text-xs font-semibold text-gray-900 min-w-3.5 text-center">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => onAdd(item.id, item.variantLabel)}
                      className="w-5 h-5 font-bold text-orange-600 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bill Summary & Place Order */}
        {cartItems.length > 0 && (
          <div className="border-t border-gray-200 px-5 py-4 bg-gray-50">
            <div className="flex flex-col gap-1.5 text-sm mb-3">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>GST ({gstRate}%)</span>
                <span>₹{gst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-gray-900 text-base pt-1.5 border-t border-gray-200">
                <span>Total</span>
                <span>₹{total.toFixed(2)}</span>
              </div>
            </div>

            {/* Customer Details */}
            <div className="flex flex-col gap-2 mb-3">
              <input
                type="text"
                value={customerName}
                onChange={(e) => onCustomerNameChange(e.target.value)}
                placeholder="Your Name *"
                className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <input
                type="tel"
                maxLength={10}
                value={customerPhone}
                onChange={(e) =>
                  onCustomerPhoneChange(e.target.value.replace(/\D/g, ""))
                }
                placeholder="10-digit Phone Number *"
                className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            {/* Payment Method: Online enabled ho tabhi toggle dikhao, warna hide karke sirf Cash dikhao */}
            {onlinePaymentEnabled ? (
              <div className="mb-3">
                <p className="text-xs font-semibold text-gray-700 mb-1.5">
                  Payment Method
                </p>
                <div className="flex bg-gray-100 p-1 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onPaymentMethodChange &&
                      onPaymentMethodChange("CASH_COUNTER")
                    }
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                      effectivePaymentMethod === "CASH_COUNTER"
                        ? "bg-amber-600 text-white shadow-sm"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Cash at Counter
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onPaymentMethodChange &&
                      onPaymentMethodChange("ONLINE")
                    }
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                      effectivePaymentMethod === "ONLINE"
                        ? "bg-green-600 text-white shadow-sm"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Pay Online (UPI / Card)
                  </button>
                </div>
              </div>
            ) : (
              <div className="mb-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 font-medium text-center">
                Payment Mode: Cash at Counter
              </div>
            )}

            <button
              onClick={onPlaceOrder}
              disabled={isSubmitting}
              className={`w-full py-2.5 text-white font-semibold rounded-xl transition cursor-pointer disabled:opacity-50 ${
                isTakeaway
                  ? "bg-blue-600 hover:bg-blue-700"
                  : "bg-orange-600 hover:bg-orange-700"
              }`}
            >
              {isSubmitting
                ? "Placing Order..."
                : effectivePaymentMethod === "ONLINE"
                ? `Pay ₹${total} Online`
                : isTakeaway
                ? `Place Takeaway Order • ₹${total}`
                : `Place Order • ₹${total}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default CartDrawer;