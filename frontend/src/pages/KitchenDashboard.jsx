import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchOrders,
  updateOrderStatus,
  confirmCashPayment,
} from "../api/orderApi";
import { logoutStaff } from "../api/authApi";
import StaffOrderCard from "../components/StaffOrderCard";
import MenuManagement from "../components/MenuManagement";
import TableManagement from "../components/TableManagement";
import SettingsManagement from "../components/SettingsManagement";

const FILTER_TABS = [
  { key: "ALL", label: "All Active" },
  { key: "AWAITING_CASH", label: "Awaiting Cash" },
  { key: "PREPARING", label: "Preparing" },
  { key: "READY", label: "Ready" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELLED", label: "Cancelled" },
];

const MODE_FILTERS = [
  { key: "ALL", label: "All Modes" },
  { key: "DINE_IN", label: "Dine-In" },
  { key: "TAKEAWAY", label: "Takeaway" },
];

const KitchenDashboard = () => {
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState("ALL");
  const [modeFilter, setModeFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [section, setSection] = useState("ORDERS"); // Default: Live Orders

  const navigate = useNavigate();

  const loadOrders = useCallback(async (showSpinner = false) => {
    try {
      if (showSpinner) setLoading(true);
      setError("");
      const data = await fetchOrders();
      setOrders(Array.isArray(data) ? data : data.results || []);
    } catch (err) {
      console.error("Failed to fetch orders:", err);
      setError("Orders load nahi ho paye. Login token ya backend check karo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = setTimeout(() => loadOrders(true), 0);
    const interval = setInterval(() => loadOrders(false), 10000); // 10s auto-refresh
    return () => {
      clearTimeout(initialLoad);
      clearInterval(interval);
    };
  }, [loadOrders]);

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      setUpdatingId(orderId);
      const currentOrder = orders.find((o) => o.id === orderId);

      const updated =
        currentOrder?.status === "AWAITING_CASH" && newStatus !== "CANCELLED"
          ? await confirmCashPayment(orderId)
          : await updateOrderStatus(orderId, newStatus);

      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o))
      );
    } catch (err) {
      console.error("Status update failed:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  // Mode ke hisaab se filter (agar order_mode missing ho toh DINE_IN fallback)
  const matchesMode = (o) => {
    if (modeFilter === "ALL") return true;
    const mode = o.order_mode || (o.table_code ? "DINE_IN" : "TAKEAWAY");
    return mode === modeFilter;
  };

  const modeFilteredOrders = orders.filter(matchesMode);

  const filteredOrders = modeFilteredOrders.filter((o) => {
    if (activeTab === "ALL") {
      return o.status !== "COMPLETED" && o.status !== "CANCELLED";
    }
    return o.status === activeTab;
  });

  const handleLogout = () => {
    logoutStaff();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-gray-200 px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              Kitchen & Staff Dashboard
            </h1>
            <p className="text-xs text-gray-500">
              Auto-refreshes every 10 seconds
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => loadOrders(true)}
              className="px-3.5 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition cursor-pointer"
            >
              Refresh
            </button>
            <button
              onClick={handleLogout}
              className="px-3.5 py-1.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200 rounded-xl hover:bg-red-100 transition cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-5">
        {/* Section Switcher Tabs */}
        <div className="flex gap-2 overflow-x-auto mb-5 border-b border-gray-200 pb-3">
          <button
            onClick={() => setSection("ORDERS")}
            className={`px-4 py-1.5 text-sm font-semibold rounded-xl whitespace-nowrap transition cursor-pointer ${
              section === "ORDERS"
                ? "bg-gray-900 text-white"
                : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
            }`}
          >
            Live Orders
          </button>
          <button
            onClick={() => setSection("MENU")}
            className={`px-4 py-1.5 text-sm font-semibold rounded-xl whitespace-nowrap transition cursor-pointer ${
              section === "MENU"
                ? "bg-gray-900 text-white"
                : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
            }`}
          >
            Menu Management
          </button>
          <button
            onClick={() => setSection("TABLES")}
            className={`px-4 py-1.5 text-sm font-semibold rounded-xl whitespace-nowrap transition cursor-pointer ${
              section === "TABLES"
                ? "bg-gray-900 text-white"
                : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
            }`}
          >
            Tables & QR
          </button>
          <button
            onClick={() => setSection("SETTINGS")}
            className={`px-4 py-1.5 text-sm font-semibold rounded-xl whitespace-nowrap transition cursor-pointer ${
              section === "SETTINGS"
                ? "bg-gray-900 text-white"
                : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
            }`}
          >
            Settings
          </button>
        </div>

        {/* Conditional Section Content */}
        {section === "MENU" ? (
          <MenuManagement />
        ) : section === "TABLES" ? (
          <TableManagement />
        ) : section === "SETTINGS" ? (
          <SettingsManagement />
        ) : (
          <>
            {/* Order Mode Filter: All / Dine-In / Takeaway */}
            <div className="flex items-center gap-2 mb-3">
              {MODE_FILTERS.map((mode) => {
                const count = orders.filter((o) => {
                  const statusOk =
                    activeTab === "ALL"
                      ? o.status !== "COMPLETED" && o.status !== "CANCELLED"
                      : o.status === activeTab;
                  if (!statusOk) return false;
                  if (mode.key === "ALL") return true;
                  const orderMode =
                    o.order_mode || (o.table_code ? "DINE_IN" : "TAKEAWAY");
                  return orderMode === mode.key;
                }).length;

                return (
                  <button
                    key={mode.key}
                    onClick={() => setModeFilter(mode.key)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                      modeFilter === mode.key
                        ? mode.key === "TAKEAWAY"
                          ? "bg-blue-600 text-white"
                          : "bg-gray-900 text-white"
                        : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {mode.label} ({count})
                  </button>
                );
              })}
            </div>

            {/* Status Filter Tabs */}
            <div className="flex gap-2 overflow-x-auto pb-3 mb-4">
              {FILTER_TABS.map((tab) => {
                const count = modeFilteredOrders.filter((o) =>
                  tab.key === "ALL"
                    ? o.status !== "COMPLETED" && o.status !== "CANCELLED"
                    : o.status === tab.key
                ).length;

                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition cursor-pointer ${
                      activeTab === tab.key
                        ? "bg-orange-600 text-white"
                        : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {tab.label} ({count})
                  </button>
                );
              })}
            </div>

            {loading && (
              <p className="text-center text-gray-500 py-10 text-sm">
                Loading orders...
              </p>
            )}

            {error && (
              <p className="text-center text-red-600 py-10 text-sm">{error}</p>
            )}

            {!loading && !error && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOrders.length > 0 ? (
                  filteredOrders.map((order) => (
                    <StaffOrderCard
                      key={order.id}
                      order={order}
                      onStatusChange={handleStatusChange}
                      updatingId={updatingId}
                      isAdmin={true}
                    />
                  ))
                ) : (
                  <p className="col-span-full text-center text-gray-500 py-12 text-sm">
                    No orders in this tab.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default KitchenDashboard;