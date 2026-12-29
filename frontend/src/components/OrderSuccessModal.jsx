import { jsPDF } from "jspdf";

const OrderSuccessModal = ({ order, onClose }) => {
  if (!order) return null;

  const isTakeaway = order.order_mode === "TAKEAWAY";
  const orderNumber = order.orders_number || order.order_number || "";
  const modeLabel = isTakeaway ? "TAKEAWAY" : "DINE-IN";
  const items = Array.isArray(order.items) ? order.items : [];

  const getItemName = (item) =>
    item.item_name_id || item.item_name || item.name || item.title || "Item";

  const getItemTotal = (item) => {
    if (item.line_total !== undefined && item.line_total !== null) {
      return Number(item.line_total);
    }
    const unitPrice = Number(
      item.unit_price_snapshot ?? item.unit_price ?? item.price ?? 0
    );
    return unitPrice * Number(item.quantity || 1);
  };

  const handleDownloadSlip = () => {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
    const pageWidth = doc.internal.pageSize.getWidth();
    let y = 16;

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("ORDER SLIP", pageWidth / 2, y, { align: "center" });

    y += 7;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Order #${orderNumber}`, pageWidth / 2, y, { align: "center" });

    y += 5.5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(`Mode: ${modeLabel}`, pageWidth / 2, y, { align: "center" });

    y += 7;
    doc.setDrawColor(200);
    doc.line(12, y, pageWidth - 12, y);

    // Customer & Table/Pickup Info
    y += 8;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Customer: ${order.customer_name || "Guest"}`, 12, y);
    doc.text(
      isTakeaway
        ? "Pickup: Counter"
        : `Table: ${order.table_code || "Counter"}`,
      pageWidth - 12,
      y,
      { align: "right" }
    );

    y += 6;
    doc.text(`Status: ${order.status || "-"}`, 12, y);

    y += 6;
    doc.line(12, y, pageWidth - 12, y);

    // Items Header
    y += 7;
    doc.setFont("helvetica", "bold");
    doc.text("Item", 12, y);
    doc.text("Qty", pageWidth - 40, y, { align: "right" });
    doc.text("Amount", pageWidth - 12, y, { align: "right" });

    y += 3;
    doc.line(12, y, pageWidth - 12, y);

    // Items List
    doc.setFont("helvetica", "normal");
    if (items.length > 0) {
      items.forEach((item) => {
        y += 7;
        const name = getItemName(item);
        const qty = item.quantity || 1;
        const amount = getItemTotal(item).toFixed(2);

        const wrappedName = doc.splitTextToSize(name, pageWidth - 62);
        doc.text(wrappedName, 12, y);
        doc.text(String(qty), pageWidth - 40, y, { align: "right" });
        doc.text(`Rs. ${amount}`, pageWidth - 12, y, { align: "right" });

        if (wrappedName.length > 1) {
          y += (wrappedName.length - 1) * 5;
        }
      });
    } else {
      y += 7;
      doc.text("No item details available", 12, y);
    }

    // Totals
    y += 6;
    doc.line(12, y, pageWidth - 12, y);

    y += 7;
    doc.text("Subtotal", 12, y);
    doc.text(`Rs. ${order.subtotal_amount ?? "0.00"}`, pageWidth - 12, y, {
      align: "right",
    });

    if (Number(order.tax_amount) > 0){
      y += 6;
      doc.text("GST", 12, y);
      doc.text(`Rs. ${order.tax_amount ?? "0.00"}`, pageWidth - 12, y, {
        align: "right",
      });
    }


    y += 7;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Total Amount", 12, y);
    doc.text(`Rs. ${order.total_amount ?? "0.00"}`, pageWidth - 12, y, {
      align: "right",
    });

    y += 12;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(110);
    doc.text(
      isTakeaway
        ? "Show this slip at the counter to collect your parcel."
        : "Thank you for ordering!",
      pageWidth / 2,
      y,
      { align: "center" }
    );

    doc.save(`order-slip-${orderNumber || "receipt"}.pdf`);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs">
      <div className="relative z-10 w-full max-w-md max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Success Banner */}
        <div
          className={`${
            isTakeaway ? "bg-blue-600" : "bg-green-600"
          } text-white px-6 py-5 text-center`}
        >
          <div className="w-12 h-12 mx-auto mb-2 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
            ✓
          </div>
          <h2 className="text-xl font-bold">Order Placed!</h2>
          <p className="text-sm text-white/90 mt-0.5">Order #{orderNumber}</p>
          <span className="inline-block mt-2 px-3 py-0.5 rounded-full text-[11px] font-bold tracking-wide bg-white/25 text-white">
            {modeLabel}
          </span>
        </div>

        {/* Order Details (Scrollable if many items) */}
        <div className="px-6 py-5 flex flex-col gap-4 text-sm overflow-y-auto">
          <div className="flex justify-between items-center pb-3 border-b border-gray-100">
            <div>
              <p className="text-gray-500 text-xs">Customer</p>
              <p className="font-semibold text-gray-900">
                {order.customer_name || "Guest"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-gray-500 text-xs">
                {isTakeaway ? "Pickup" : "Table"}
              </p>
              <p className="font-semibold text-gray-900">
                {isTakeaway
                  ? "Counter Pickup"
                  : order.table_code || "Counter"}
              </p>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-amber-900 text-xs">
            <span className="font-semibold">Status:</span>{" "}
            {order.status === "AWAITING_CASH"
              ? isTakeaway
                ? "Please pay cash at the counter to confirm your takeaway order."
                : "Please pay cash at the counter to confirm your order."
              : order.status}
          </div>

          {/* Ordered Items */}
          {items.length > 0 && (
            <div className="flex flex-col gap-2 pb-3 border-b border-gray-100">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Ordered Items
              </p>
              <div className="flex flex-col gap-1.5">
                {items.map((item, idx) => (
                  <div
                    key={item.id || `${getItemName(item)}-${idx}`}
                    className="flex justify-between items-center gap-2 text-gray-800"
                  >
                    <span className="truncate">
                      {getItemName(item)}{" "}
                      <span className="text-gray-500 text-xs">
                        × {item.quantity || 1}
                      </span>
                    </span>
                    <span className="font-medium whitespace-nowrap">
                      ₹{getItemTotal(item).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bill Breakdown */}
          <div className="flex flex-col gap-1.5 pt-1">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>₹{order.subtotal_amount}</span>
            </div>
            {Number(order.tax_amount) > 0 && (
            <div className="flex justify-between text-gray-600">
              <span>GST</span>
              <span>₹{order.tax_amount}</span>
            </div>
            )}
            <div className="flex justify-between font-bold text-gray-900 text-base pt-2 border-t border-gray-200">
              <span>Total Amount</span>
              <span>₹{order.total_amount}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2.5 mt-1">
            <button
              onClick={handleDownloadSlip}
              className="flex-1 py-2.5 bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold rounded-xl transition cursor-pointer"
            >
              Download Slip
            </button>
            <button
              onClick={onClose}
              className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-xl transition cursor-pointer"
            >
              Done / Order More
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderSuccessModal;