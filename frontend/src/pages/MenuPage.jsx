import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import MenuHeader from "../components/MenuHeader";
import CategoryTabs from "../components/CategoryTab";
import MenuItemCard from "../components/MenuItemsCard";
import CartBar from "../components/CartBar";
import CartDrawer from "../components/CartDrawer";
import OrderSuccessModal from "../components/OrderSuccessModal";

import { 
  fetchMenu, 
  createOrder, 
  resolveTableByToken,
  initiateOnlinePayment,
  verifyOnlinePayment, 
} from "../api/menuApi";

const getCartKey = (itemId, variantLabel) =>
  variantLabel ? `${itemId}::${variantLabel}` : `${itemId}`;

const MenuPage = () => {
  const [searchParams] = useSearchParams();
  const qrToken = searchParams.get("table");

  const [restaurantInfo, setRestaurantInfo] = useState({
    name: "",
    tableNumber: "",
    gstRate: 0,
    onlinePaymentEnabled: false,
  });
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState(["All"]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState({});
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderMode, setOrderMode] = useState(qrToken ? "DINE_IN" : "TAKEAWAY")
  const [paymentMethod, setPaymentMethod] = useState("CASH_COUNTER");

  const [tableInfo, setTableInfo] = useState({
    tableId: null,
    tableCode: "",
    restaurantId: null,
  });

  const [placeOrder, setPlaceOrder] = useState(null);

  const pageError = error;
  const pageLoading = loading;

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 3000);
  };

  // Step 1: QR token ho toh table resolve karo, warna bina QR direct public menu load karo
  useEffect(() => {
    const initPage = async () => {
      try {
        setLoading(true);
        setError("");

        if (qrToken) {
          const data = await resolveTableByToken(qrToken);

          setTableInfo({
            tableId: data.table_id,
            tableCode: data.table_code,
            restaurantId: data.restaurant_id,
          });

          setRestaurantInfo({
            name: data.restaurant_name || "Restaurant",
            tableNumber: data.table_code || "",
            gstRate: Number(data.restaurant?.gst_rate ?? 0),
            onlinePaymentEnabled: Boolean(data.online_payment_enabled),
          });
        } else {
          const data = await fetchMenu();
          const rawItems = Array.isArray(data) ? data : data.items || [];
          const availableItems = rawItems.filter(
            (item) => item.is_in_stock !== false
          );
          setMenuItems(availableItems);

          setTableInfo({
            tableId: null,
            tableCode: "Counter",
            restaurantId: data.restaurant?.id || null,
          });

          setRestaurantInfo({
            name: data.restaurant?.name || "Menu",
            tableNumber: "Counter",
            gstRate: Number(data.restaurant?.gst_rate ?? 0),
            onlinePaymentEnabled: Boolean(data.restaurant?.online_payment_enabled)
          });

          const uniqueCats = [
            "All",
            ...new Set(availableItems.map((item) => item.category).filter(Boolean)),
          ];
          setCategories(uniqueCats);
          setLoading(false);
        }
      } catch (err) {
        console.error("Init failed:", err);
        setError(
          qrToken
            ? "Invalid or inactive table QR code."
            : "Menu load nahi ho paya. Backend server check karo."
        );
        setLoading(false);
      }
    };

    initPage();
  }, [qrToken]);

  // Step 2: QR wale case mein jab restaurantId resolve ho jaye, tab us restaurant ka menu fetch karo
  useEffect(() => {
    if (!qrToken || !tableInfo.restaurantId) return;

    const loadMenu = async () => {
      try {
        setLoading(true);
        setError("");
        const data = await fetchMenu(tableInfo.restaurantId);

        const rawItems = Array.isArray(data) ? data : data.items || [];
        const availableItems = rawItems.filter(
          (item) => item.is_in_stock !== false
        );
        setMenuItems(availableItems);

        const restName = data.restaurant?.name || data.restaurant_name;
        if (restName) {
          setRestaurantInfo((prev) => ({
            name: restName,
            tableNumber: data.table?.table_code || data.table_number || prev.tableNumber,
            gstRate: Number(data.restaurant?.gst_rate ?? prev.gstRate ?? 0),
            onlinePaymentEnabled: Boolean(data.restaurant?.online_payment_enabled ?? prev.onlinePaymentEnabled),
          }));
        }

        const uniqueCats = [
          "All",
          ...new Set(availableItems.map((item) => item.category).filter(Boolean)),
        ];
        setCategories(uniqueCats);
      } catch (err) {
        console.error("Failed to fetch menu:", err);
        setError("Menu load nahi ho paya. Backend server check karo.");
      } finally {
        setLoading(false);
      }
    };

    loadMenu();
  }, [qrToken, tableInfo.restaurantId]);

  useEffect(() => {
    if (!restaurantInfo.onlinePaymentEnabled && paymentMethod === "ONLINE"){
      setPaymentMethod("CASH_METHOD");
    }
  }, [restaurantInfo.onlinePaymentEnabled, paymentMethod])

  const getQuantity = (itemId, variantLabel = null) =>
    cart[getCartKey(itemId, variantLabel)] || 0;

  const handleAdd = (id, variantLabel = null) => {
    const key = getCartKey(id, variantLabel);
    setCart((prev) => ({
      ...prev,
      [key]: (prev[key] || 0) + 1,
    }));
  };

  const handleRemove = (id, variantLabel = null) => {
    const key = getCartKey(id, variantLabel);
    setCart((prev) => {
      const updated = { ...prev };
      if (!updated[key] || updated[key] <= 1) {
        delete updated[key];
      } else {
        updated[key] -= 1;
      }
      return updated;
    });
  };

  const cartItems = Object.entries(cart)
    .map(([cartKey, quantity]) => {
      const [itemId, variantLabel] = cartKey.split("::");
      const item = menuItems.find((i) => i.id === itemId);
      if (!item) return null;

      const variant = variantLabel
        ? item.variants?.find((v) => v.label === variantLabel)
        : null;

      return {
        ...item,
        cartKey,
        variantLabel: variant?.label || null,
        unitPrice: variant ? Number(variant.price) : Number(item.base_price),
        quantity,
      };
    })
    .filter(Boolean);

  const handlePlaceOrder = async () => {
    if (!tableInfo.restaurantId) {
      showToast("Restaurant info missing. Please refresh the page.");
      return;
    }

    if (!customerName.trim() || customerPhone.length !== 10) {
      showToast("Please enter your name and a valid 10-digit phone number.");
      return;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        restaurant_id: tableInfo.restaurantId,
        table_id: orderMode === "DINE_IN" ? tableInfo.tableId || null : null,
        table_code: orderMode === "DINE_IN" ? tableInfo.tableCode || "" : "Counter",
        order_mode: tableInfo.tableId ? orderMode : "TAKEAWAY",
        payment_method: paymentMethod,
        customer_name: customerName.trim(),
        customer_phone: customerPhone,
        items: cartItems.map((item) => ({
          mongo_item_id: item.id,
          variant: item.variantLabel,
          quantity: item.quantity,
        })),
      };

      const order = await createOrder(payload);

      // Flow A: Cash at Counter
      if (paymentMethod === "CASH_COUNTER") {
        setCart({});
        setCustomerName("");
        setCustomerPhone("");
        setIsCartOpen(false);
        setPlaceOrder(order);
        showToast(
          `Order ${order.order_number || order.orders_number || ""} placed! Pay cash at the counter.`
        );
        return;
      }

      // Flow B: Online Payment (Razorpay)
      if (!window.Razorpay) {
        showToast("Payment SDK load nahi hua. Page refresh karke try karo.");
        return;
      }

      const initData = await initiateOnlinePayment(order.id);

      const options = {
        key: initData.razorpay_key_id,
        amount: initData.amount_in_paise,
        currency: initData.currency || "INR",
        name: restaurantInfo.name || "Restaurant",
        description: `Order #${initData.orders_number}`,
        order_id: initData.razorpay_order_id,
        prefill: {
          name: customerName.trim(),
          contact: customerPhone,
        },
        theme: {
          color: "#ea580c",
        },
        handler: async (response) => {
          try {
            const verifyRes = await verifyOnlinePayment(order.id, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            setCart({});
            setCustomerName("");
            setCustomerPhone("");
            setIsCartOpen(false);
            setPlaceOrder({
              ...order,
              status: verifyRes.order_status || "CONFIRMED",
            });
            showToast("Payment successful! Order confirmed.");
          } catch (verifyErr) {
            console.error("Verification failed:", verifyErr);
            showToast("Payment verify nahi ho paya. Staff se contact karo.");
          }
        },
        modal: {
          ondismiss: () => {
            showToast("Payment cancel ho gaya. Aap dobara try kar sakte ho.");
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      console.error("Order/Payment failed:", err);
      const msg =
        err.response?.data?.error?.message ||
        "Order ya payment start nahi ho paya. Dobara try karo.";
      showToast(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredItems = menuItems.filter((item) => {
    const matchCategory =
      activeCategory === "All" || item.category === activeCategory;
    const matchSearch = item.name
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    return item.is_in_stock !== false && matchCategory && matchSearch;
  });

  const totalItems = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const totalPrice = cartItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 bg-green-600 text-white text-sm font-medium px-5 py-2.5 rounded-xl shadow-lg">
          {toastMessage}
        </div>
      )}

      <MenuHeader
        name={restaurantInfo.name || "Menu"}
        tableNumber={restaurantInfo.tableNumber}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <main className="max-w-3xl md:max-w-6xl mx-auto px-4 pt-4">
        {!pageError && tableInfo.restaurantId && (
          <CategoryTabs
            categories={categories}
            activeCategory={activeCategory}
            onSelect={setActiveCategory}
          />
        )}

        {pageLoading && (
          <p className="text-center text-gray-500 py-10 text-sm">
            Loading menu...
          </p>
        )}

        {pageError && (
          <p className="text-center text-red-600 py-10 text-sm">{pageError}</p>
        )}

        {!pageLoading && !pageError && (
          <div className="flex flex-col md:flex-row md:flex-wrap gap-3 md:gap-4">
            {filteredItems.length > 0 ? (
              filteredItems.map((item) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  getQuantity={getQuantity}
                  onAdd={handleAdd}
                  onRemove={handleRemove}
                />
              ))
            ) : (
              <p className="w-full text-center text-gray-500 py-10 text-sm">
                No dishes found.
              </p>
            )}
          </div>
        )}
      </main>

      <CartBar
        totalItems={totalItems}
        totalPrice={totalPrice}
        onViewCart={() => setIsCartOpen(true)}
      />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        onAdd={handleAdd}
        onRemove={handleRemove}
        onPlaceOrder={handlePlaceOrder}
        isSubmitting={isSubmitting}
        customerName={customerName}
        onCustomerNameChange={setCustomerName}
        customerPhone={customerPhone}
        onCustomerPhoneChange={setCustomerPhone}
        orderMode={tableInfo.tableId ? orderMode: "TAKEAWAY"}
        canToggleOrderMode={Boolean(tableInfo.tableId)}
        onOrderModeChange={setOrderMode}
        gstRate={restaurantInfo.gstRate}
        paymentMethod={paymentMethod}
        onPaymentMethodChange={setPaymentMethod}
        onlinePaymentEnabled={restaurantInfo.onlinePaymentEnabled}
        />

      <OrderSuccessModal
        order={placeOrder}
        onClose={() => setPlaceOrder(null)}
      />
    </div>
  );
};

export default MenuPage;