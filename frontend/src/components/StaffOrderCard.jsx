const STATUS_CONFIG = {
  AWAITING_CASH: {
    label: "Awaiting Cash",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    nextAction: "Confirm Cash",
    nextStatus: "CONFIRMED",
    btnColor: "bg-amber-600 hover:bg-amber-700",
  },
  PAYMENT_PENDING: {
    label: "Payment Pending",
    badge: "bg-gray-100 text-gray-700 border-gray-200",
    nextAction: null,
    nextStatus: null,
  },
  CONFIRMED: {
    label: "Confirmed",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
    nextAction: "Complete Order",
    nextStatus: "COMPLETED",
    btnColor: "bg-green-600 hover:bg-green-700",
  },
  PREPARING: {
    label: "Preparing",
    badge: "bg-blue-100 text-blue-800 border-blue-200",
    nextAction: "Mark Ready",
    nextStatus: "READY",
    btnColor: "bg-blue-600 hover:bg-blue-700",
  },
  READY: {
    label: "Ready to Serve",
    badge: "bg-green-100 text-green-800 border-green-200",
    nextAction: "Complete Order",
    nextStatus: "COMPLETED",
    btnColor: "bg-green-600 hover:bg-green-700",
  },
  COMPLETED: {
    label: "Completed",
    badge: "bg-gray-100 text-gray-600 border-gray-200",
    nextAction: null,
    nextStatus: null,
  },
  CANCELLED: {
    label: "Cancelled",
    badge: "bg-red-100 text-red-700 border-red-200",
    nextAction: null,
    nextStatus: null,
  },
};

const StaffOrderCard = ({ order, onStatusChange, updatingId, isAdmin = false }) => {
  const isTakeaway =
    order.order_mode === "TAKEAWAY" ||
    (!order.order_mode && !order.table_code);

  const baseConfig = STATUS_CONFIG[order.status] || {
    label: order.status,
    badge: "bg-gray-100 text-gray-700 border-gray-200",
    nextAction: null,
    nextStatus: null,
  };

  const statusLabel =
    order.status === "READY" && isTakeaway
      ? "Ready for Pickup"
      : baseConfig.label;
    
  const canCancel = 
      isAdmin && 
      order.status !== "COMPLETED" &&
      order.status !== "CANCELLED";

  const isUpdating = updatingId === order.id;

  return (
    <div
      className={`bg-white rounded-2xl border border-gray-200 border-l-4 shadow-xs p-4 flex flex-col gap-3 ${
        isTakeaway ? "border-l-blue-600" : "border-l-orange-500"
      }`}
    >
      {/* Header: Order # + Mode/Table Badge */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-bold text-gray-900">
            #{order.orders_number}
          </p>
          <p className="text-xs text-gray-500 mt-0.5 truncate">
            {order.customer_name || "Guest"}
            {order.customer_phone ? ` • ${order.customer_phone}` : ""}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span
            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${
              isTakeaway
                ? "bg-blue-600 text-white"
                : "bg-orange-100 text-orange-800 border border-orange-200"
            }`}
          >
            {isTakeaway ? "TAKEAWAY" : "DINE-IN"}
          </span>
          <span className="text-[11px] font-bold bg-gray-900 text-white px-2.5 py-0.5 rounded-lg">
            {isTakeaway ? "Counter" : order.table_code || "Table"}
          </span>
        </div>
      </div>

      {/* Status Badge & Payment */}
      <div className="flex items-center justify-between text-xs">
        <span
          className={`font-semibold px-2.5 py-0.5 rounded-full border ${baseConfig.badge}`}
        >
          {statusLabel}
        </span>
        <span className="text-gray-500 font-medium">
          {order.Payment_method}
        </span>
      </div>

      {/* Items List */}
      <div className="border-y border-gray-100 py-2.5 flex flex-col gap-1.5 text-sm">
        {(order.items || []).map((item) => (
          <div key={item.id} className="flex justify-between gap-2 text-gray-800">
            <span className="min-w-0">
              <span className="font-semibold text-orange-600">
                {item.quantity}×
              </span>{" "}
              {item.item_name_id || item.mongo_items_id}
            </span>
            <span className="text-gray-500 whitespace-nowrap">
              ₹{item.line_total}
            </span>
          </div>
        ))}
      </div>

      {/* Total & Action Button */}
      <div className="flex items-center justify-between pt-0.5">
        <span className="text-sm font-bold text-gray-900">
          Total: ₹{order.total_amount}
        </span>

        <div className="flex items-center gap-1.5">
          { canCancel && (
            <button onClick={() => {
              if (window.confirm(`Order #${order.orders_number} cancel karna hai?`)) {
                onStatusChange(order.id, "CANCELLED");
                }
              }}
              disabled={isUpdating}
              className="px-3 py-1.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200 rounded-xl hover:bg-red-100 transition cursor-pointer disabled:opacity-50">
              Cancel
            </button>
          )}
        {baseConfig.nextAction && (
          <button
            onClick={() => onStatusChange(order.id, baseConfig.nextStatus)}
            disabled={isUpdating}
            className={`px-3.5 py-1.5 text-xs font-semibold text-white rounded-xl transition cursor-pointer disabled:opacity-50 ${baseConfig.btnColor}`}
          >
            {isUpdating ? "Updating..." : baseConfig.nextAction}
          </button>
        )}
        </div>
      </div>
    </div>
  );
};

export default StaffOrderCard;