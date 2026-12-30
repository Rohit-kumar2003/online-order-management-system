import { useEffect, useState } from "react";
import apiClient from "../api/client";

const formatCurrency = (value) =>
  `₹${Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const StatCard = ({ title, amount, ordersCount, accent = "text-gray-900" }) => (
  <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
      {title}
    </p>
    <p className={`text-2xl font-bold mt-2 ${accent}`}>
      {formatCurrency(amount)}
    </p>
    <p className="text-xs text-gray-500 mt-1">
      {ordersCount ?? 0} {ordersCount === 1 ? "order" : "orders"}
    </p>
  </div>
);

const AnalyticsTab = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await apiClient.get("/admin/analytics/");
      setData(res.data);
    } catch (err) {
      console.error("Failed to load analytics:", err);
      setError("Analytics load nahi ho paya. Backend server ya token check karo.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  if (loading) {
    return (
      <p className="text-center text-gray-500 py-10 text-sm">
        Loading analytics...
      </p>
    );
  }

  if (error) {
    return (
      <div className="text-center py-10">
        <p className="text-red-600 text-sm mb-3">{error}</p>
        <button
          onClick={loadAnalytics}
          className="px-4 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-xl hover:bg-gray-800 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const daily = data.daily_sales || {};
  const weekly = data.weekly_sales || {};
  const monthly = data.monthly_sales || {};
  const paymentEntries = Object.entries(data.payment_breakdown || {});
  const busiestDay = data.busiest_day_last_30_days || null;
  const topDishes = Array.isArray(data.top_dishes) ? data.top_dishes : [];
  const orderModeEntries = Object.entries(data.order_mode_breakdown || {});

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Sales Analytics</h2>
          <p className="text-xs text-gray-500">
            Revenue, orders aur top-selling dishes ka overview
          </p>
        </div>
        <button
          onClick={loadAnalytics}
          className="px-3.5 py-1.5 text-xs font-semibold bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-100 transition cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Today's Sales"
          amount={daily.revenue}
          ordersCount={daily.orders}
          accent="text-orange-600"
        />
        <StatCard
          title="Last 7 Days"
          amount={weekly.revenue}
          ordersCount={weekly.orders}
          accent="text-blue-600"
        />
        <StatCard
          title="Last 30 Days"
          amount={monthly.revenue ?? data.total_monthly_revenue}
          ordersCount={monthly.orders}
          accent="text-green-600"
        />
      </div>

      {/* Payment Breakdown + Busiest Day */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
          <h3 className="text-sm font-bold text-gray-900 mb-3">
            Payment Breakdown (Orders)
          </h3>
          {paymentEntries.length === 0 ? (
            <p className="text-xs text-gray-500">No payment data yet.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {paymentEntries.map(([method, count]) => (
                <div
                  key={method}
                  className="flex items-center justify-between text-sm border-b border-gray-100 pb-2 last:border-b-0 last:pb-0"
                >
                  <span className="font-semibold text-gray-800">
                    {method.replaceAll("_", " ")}
                  </span>
                  <span className="font-bold text-gray-900">
                    {count} {count === 1 ? "order" : "orders"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
          <h3 className="text-sm font-bold text-gray-900 mb-3">
            Order Mode (This Month)
          </h3>
          {orderModeEntries.length === 0 ? (
            <p className="text-xs text-gray-500">No order mode data yet.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {orderModeEntries.map(([mode, info]) => (
                <div
                  key={mode}
                  className="flex items-center justify-between text-sm border-b border-gray-100 pb-2 last:border-b-0 last:pb-0"
                >
                  <div>
                    <p
                      className={`font-semibold ${
                        mode === "TAKEAWAY" ? "text-blue-700" : "text-orange-700"
                      }`}
                    >
                      {mode === "TAKEAWAY" ? "Takeaway" : "Dine-In"}
                    </p>
                    <p className="text-xs text-gray-500">
                      {info.orders ?? 0}{" "}
                      {info.orders === 1 ? "order" : "orders"}
                    </p>
                  </div>
                  <span className="font-bold text-gray-900">
                    {formatCurrency(info.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col justify-between">
          <h3 className="text-sm font-bold text-gray-900 mb-3">
            Busiest Day (Last 30 Days)
          </h3>
          {busiestDay ? (
            <div>
              <p className="text-xl font-bold text-gray-900">
                {busiestDay.date || "-"}
              </p>
              <p className="text-sm text-gray-600 mt-1">
                {busiestDay.orders ?? 0}{" "}
                {busiestDay.orders === 1 ? "order" : "orders"} placed
              </p>
            </div>
          ) : (
            <p className="text-xs text-gray-500">Not enough data yet.</p>
          )}
        </div>
      </div>

      {/* Top Dishes */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
        <h3 className="text-sm font-bold text-gray-900 mb-3">Top Dishes</h3>
        {topDishes.length === 0 ? (
          <p className="text-xs text-gray-500">No dish sales data yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-xs text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-3 font-semibold">#</th>
                  <th className="py-2 pr-3 font-semibold">Dish</th>
                  <th className="py-2 font-semibold text-right">Qty Sold</th>
                </tr>
              </thead>
              <tbody>
                {topDishes.map((dish, idx) => (
                  <tr
                    key={`${dish.dish_name}-${idx}`}
                    className="border-b border-gray-100 last:border-b-0"
                  >
                    <td className="py-2.5 pr-3 text-gray-500">{idx + 1}</td>
                    <td className="py-2.5 pr-3 font-semibold text-gray-900">
                      {dish.dish_name}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-gray-900">
                      {dish.quantity_sold}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AnalyticsTab;