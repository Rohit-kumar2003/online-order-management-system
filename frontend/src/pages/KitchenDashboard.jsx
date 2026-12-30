import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchOrders,
  updateOrderStatus,
  confirmCashPayment,
} from "../api/orderApi";
import apiClient from "../api/client";
import { logoutStaff } from "../api/authApi";
import StaffOrderCard from "../components/StaffOrderCard";
import MenuManagement from "../components/MenuManagement";
import TableManagement from "../components/TableManagement";
import SettingsManagement from "../components/SettingsManagement";
import AnalyticsTab from "../components/AnalyticsTab";

const FILTER_TABS = [
  { key: "ALL", label: "All Active" },
  { key: "AWAITING_CASH", label: "Awaiting Cash" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELLED", label: "Cancelled" },
];

const MODE_FILTERS = [
  { key: "ALL", label: "All Modes" },
  { key: "DINE_IN", label: "Dine-In" },
  { key: "TAKEAWAY", label: "Takeaway" },
];

// API base URL se WebSocket base URL banana (e.g. http://10.220.2.55:8000/api/v1 -> ws://10.220.2.55:8000)
const getWsBaseUrl = () => {
  if (import.meta.env.VITE_WS_BASE_URL) {
    return import.meta.env.VITE_WS_BASE_URL;
  }
  const parsed = new URL(import.meta.env.VITE_WS_BASE_URL);
  const protocol = parsed.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${parsed.host}`;
};

const KitchenDashboard = () => {
  const [orders, setOrders] = useState([]);
  // Refresh ke baad state maintain rakhne ke liye localStorage se initialize
  const [activeTab, setActiveTab] = useState(
    () => localStorage.getItem("kitchen_active_tab") || "ALL"
  );
  const [modeFilter, setModeFilter] = useState(
    () => localStorage.getItem("kitchen_mode_filter") || "ALL"
  );
  const [section, setSection] = useState(
    () => localStorage.getItem("kitchen_section") || "ORDERS"
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  // Backend se dynamic restaurantId & WS connection status
  const [restaurantId, setRestaurantId] = useState("");
  const [wsConnected, setWsConnected] = useState(false);

  const navigate = useNavigate();

  // State change hone par localStorage mein save karo
  useEffect(() => {
    localStorage.setItem("kitchen_section", section);
  }, [section]);

  useEffect(() => {
    localStorage.setItem("kitchen_active_tab", activeTab);
  }, [activeTab]);

  useEffect(() => {
    localStorage.setItem("kitchen_mode_filter", modeFilter);
  }, [modeFilter]);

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

  // 1. Initial orders load + backend se restaurantId fetch
  useEffect(() => {
    loadOrders(true);

    const loadRestaurantId = async () => {
      try {
        const res = await apiClient.get("/admin/settings/");
        if (res.data?.id) {
          setRestaurantId(res.data.id);
        }
      } catch (err) {
        console.error("Failed to fetch restaurant info for WebSocket:", err);
      }
    };

    loadRestaurantId();
  }, [loadOrders]);

  // 2. Real-time WebSocket connection (with auto-reconnect)
  useEffect(() => {
    if (!restaurantId) return;

    let ws;
    let reconnectTimer;
    let isUnmounted = false;

    const connectWebSocket = () => {
      const wsUrl = `${getWsBaseUrl()}/ws/admin/orders/${restaurantId}/`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        if (!isUnmounted) setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const incomingOrder = data.order;
          if (!incomingOrder) return;

          setOrders((prev) => {
            const exists = prev.some((o) => o.id === incomingOrder.id);
            if (exists) {
              return prev.map((o) =>
                o.id === incomingOrder.id ? { ...o, ...incomingOrder } : o
              );
            }
            return [incomingOrder, ...prev];
          });
        } catch (parseErr) {
          console.error("Failed to parse WebSocket message:", parseErr);
        }
      };

      ws.onclose = () => {
        if (!isUnmounted) {
          setWsConnected(false);
          reconnectTimer = setTimeout(connectWebSocket, 3000); // 3s auto-reconnect
        }
      };

      ws.onerror = (err) => {
        console.error("WebSocket error:", err);
        ws.close();
      };
    };

    connectWebSocket();

    return () => {
      isUnmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [restaurantId]);

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      setUpdatingId(orderId);
      const currentOrder = orders.find((o) => o.id === orderId);

      const updated =
        currentOrder?.status === "AWAITING_CASH" && newStatus !== "CANCELLED"
          ? await confirmCashPayment(orderId)
          : await updateOrderStatus(orderId, newStatus);

      setOrders((prev) =>
        prev.map((o) => {
          if (o.id !== orderId) return o;
          return {
            ...o,
            ...updated,
            // confirmCashPayment 'status: CAPTURED' aur 'order_status: CONFIRMED' bhejta hai
            status: updated.order_status || updated.status || o.status,
          };
        })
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
    localStorage.removeItem("kitchen_section");
    localStorage.removeItem("kitchen_active_tab");
    localStorage.removeItem("kitchen_mode_filter");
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
            <p className="text-xs flex items-center gap-1.5 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  wsConnected ? "bg-green-500" : "bg-amber-500"
                }`}
              />
              <span className={wsConnected ? "text-green-700" : "text-gray-500"}>
                {wsConnected
                  ? "Live updates connected"
                  : "Connecting to live updates..."}
              </span>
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
            onClick={() => setSection("ANALYTICS")}
            className={`px-4 py-1.5 text-sm font-semibold rounded-xl whitespace-nowrap transition cursor-pointer ${
              section === "ANALYTICS"
                ? "bg-gray-900 text-white"
                : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
            }`}
          >
            Analytics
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
        ) : section === "ANALYTICS" ? (
          <AnalyticsTab />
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