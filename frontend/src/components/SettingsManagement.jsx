import { useEffect, useState } from "react";
import apiClient from "../api/client";

const GST_PRESETS = [0, 5, 12, 18, 28, 50];

const SettingsManagement = () => {
  const [restaurantId, setRestaurantId] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [gstRate, setGstRate] = useState("");
  const [currentGst, setCurrentGst] = useState(0);

  // Payment config state
  const [gateway, setGateway] = useState("RAZORPAY");
  const [isPaymentEnabled, setIsPaymentEnabled] = useState(false);
  const [togglingPayment, setTogglingPayment] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState({ type: "", text: "" });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  useEffect(() => {
    const loadSettings = async () => {
      try {
        setLoading(true);
        const res = await apiClient.get("/admin/settings/");
        const restId = res.data.id || "";
        const savedRate = Number(res.data.gst_rate ?? 0);

        setRestaurantId(restId);
        setRestaurantName(res.data.name || "");
        setCurrentGst(savedRate);
        setGstRate(String(savedRate));

        if (restId) {
          try {
            const payRes = await apiClient.get(
              `/admin/restaurants/${restId}/payment-config/`
            );
            setGateway(
              payRes.data.gateway && payRes.data.gateway !== "NONE"
                ? payRes.data.gateway
                : "RAZORPAY"
            );
            setIsPaymentEnabled(Boolean(payRes.data.is_enabled));
            setApiKey(payRes.data.api_key || "");
          } catch (payErr) {
            console.error("Failed to load payment config:", payErr);
          }
        }
      } catch (err) {
        console.error("Failed to load settings:", err);
        setMessage({
          type: "error",
          text: "Settings load nahi ho payi. Backend URL ya token check karo.",
        });
      } finally {
        setLoading(false);
      }
    };
    loadSettings();
  }, []);

  const handleSaveGst = async (e) => {
    e.preventDefault();
    const numericRate = Number(gstRate);

    if (Number.isNaN(numericRate) || numericRate < 0 || numericRate > 50) {
      setMessage({
        type: "error",
        text: "GST rate 0 se 50 ke beech hona chahiye.",
      });
      return;
    }

    try {
      setSaving(true);
      setMessage({ type: "", text: "" });
      const res = await apiClient.patch("/admin/settings/", {
        gst_rate: numericRate,
      });
      const updatedRate = Number(res.data.gst_rate ?? 0);
      setCurrentGst(updatedRate);
      setGstRate(String(updatedRate));
      setMessage({
        type: "success",
        text: `GST rate updated to ${updatedRate}%!`,
      });
    } catch (err) {
      console.error("Failed to update GST:", err);
      setMessage({
        type: "error",
        text:
          err.response?.data?.error?.message ||
          "GST rate update karne mein error aaya.",
      });
    } finally {
      setSaving(false);
    }
  };

  // Toggle ON/OFF karte hi turant API call
  const handleTogglePayment = async () => {
    if (!restaurantId || togglingPayment) return;

    const nextEnabled = !isPaymentEnabled;
    // Optimistic UI update
    setIsPaymentEnabled(nextEnabled);
    setPaymentMessage({ type: "", text: "" });

    try {
      setTogglingPayment(true);
      await apiClient.put(
        `/admin/restaurants/${restaurantId}/payment-config/`,
        {
          gateway: nextEnabled ? gateway || "RAZORPAY" : "NONE",
          is_enabled: nextEnabled,
        }
      );
      setPaymentMessage({
        type: "success",
        text: nextEnabled
          ? "Online payment enabled!"
          : "Online payment disabled.",
      });
    } catch (err) {
      // Fail hone par wapas revert
      setIsPaymentEnabled(!nextEnabled);
      console.error("Failed to toggle payment:", err);
      setPaymentMessage({
        type: "error",
        text:
          err.response?.data?.error?.message ||
          "Toggle update karne mein error aaya.",
      });
    } finally {
      setTogglingPayment(false);
    }
  };

  // Save button sirf Razorpay Keys config ke liye
  const handleSavePaymentKeys = async (e) => {
    e.preventDefault();
    if (!restaurantId) return;

    const payload = {
      api_key: apiKey.trim(),
    };
    if (apiSecret.trim()) {
      payload.api_secret = apiSecret.trim();
    }

    try {
      setSavingPayment(true);
      setPaymentMessage({ type: "", text: "" });
      await apiClient.put(
        `/admin/restaurants/${restaurantId}/payment-config/`,
        payload
      );
      setApiSecret("");
      setPaymentMessage({
        type: "success",
        text: "Razorpay keys saved successfully!",
      });
    } catch (err) {
      console.error("Failed to update payment keys:", err);
      setPaymentMessage({
        type: "error",
        text:
          err.response?.data?.error?.message ||
          "Razorpay keys save karne mein error aaya.",
      });
    } finally {
      setSavingPayment(false);
    }
  };

  if (loading) {
    return (
      <p className="text-center text-gray-500 py-10 text-sm">
        Loading settings...
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 max-w-4xl">
      {/* Card 1: GST Settings */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Restaurant Settings
            </h2>
            {restaurantName && (
              <p className="text-xs text-gray-500 mt-0.5">{restaurantName}</p>
            )}
          </div>
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full border whitespace-nowrap ${
              currentGst > 0
                ? "bg-orange-50 text-orange-700 border-orange-200"
                : "bg-gray-100 text-gray-600 border-gray-200"
            }`}
          >
            Current GST: {currentGst}%
          </span>
        </div>

        <form onSubmit={handleSaveGst} className="mt-5 flex flex-col gap-4">
          <div>
            <label className="block text-sm font-semibold text-gray-800 mb-1.5">
              GST Rate (%)
            </label>
            <div className="flex flex-wrap gap-2 mb-2.5">
              {GST_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGstRate(String(preset))}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition cursor-pointer ${
                    Number(gstRate) === preset
                      ? "bg-orange-600 text-white border-orange-600"
                      : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  {preset}%
                </button>
              ))}
            </div>
            <input
              type="number"
              step="0.01"
              min="0"
              max="50"
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
              placeholder="e.g. 5"
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            <p className="text-xs text-gray-500 mt-1.5">
              Ye rate saare naye orders par apply hoga (0% rakhne par GST hide
              ho jayega).
            </p>
          </div>

          {message.text && (
            <div
              className={`px-3.5 py-2 rounded-xl text-xs font-medium border ${
                message.type === "success"
                  ? "bg-green-50 text-green-700 border-green-200"
                  : "bg-red-50 text-red-700 border-red-200"
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-400 text-white text-sm font-semibold rounded-xl transition cursor-pointer"
          >
            {saving ? "Saving..." : "Save GST Settings"}
          </button>
        </form>
      </div>

      {/* Card 2: Online Payment (Razorpay) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Online Payment Setup
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Toggle on/off immediately; save keys below
            </p>
          </div>

          {/* Instant Toggle Switch */}
          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-bold ${
                isPaymentEnabled ? "text-green-700" : "text-gray-500"
              }`}
            >
              {isPaymentEnabled ? "Enabled" : "Disabled"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isPaymentEnabled}
              disabled={togglingPayment}
              onClick={handleTogglePayment}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                isPaymentEnabled ? "bg-green-600" : "bg-gray-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  isPaymentEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSavePaymentKeys}
          className="mt-5 flex flex-col gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Razorpay Key ID
            </label>
            <input
              type="text"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="rzp_test_xxxxxxxxxxxxx"
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Razorpay Key Secret
            </label>
            <input
              type="password"
              value={apiSecret}
              onChange={(e) => setApiSecret(e.target.value)}
              placeholder="Leave blank to keep existing secret"
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {paymentMessage.text && (
            <div
              className={`px-3.5 py-2 rounded-xl text-xs font-medium border ${
                paymentMessage.type === "success"
                  ? "bg-green-50 text-green-700 border-green-200"
                  : "bg-red-50 text-red-700 border-red-200"
              }`}
            >
              {paymentMessage.text}
            </div>
          )}

          <button
            type="submit"
            disabled={savingPayment}
            className="w-full py-2.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white text-sm font-semibold rounded-xl transition cursor-pointer"
          >
            {savingPayment ? "Saving Keys..." : "Save Razorpay Keys"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default SettingsManagement;