import { useEffect, useState } from "react";
import apiClient from "../api/client";

const GST_PRESETS = [0, 5, 12, 18];

const SettingsManagement = () => {
    const [gstRate, setGstRate] = useState("");
    const [restaurantName, setRestaurantName] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState({ type:"", text:""});

    useEffect( () => {
        const loadSettings = async () => {
            try {
                setLoading(true);
                const res = await apiClient.get("/admin/settings/");
                setRestaurantName(res.data.gst_rate || "");
                setGstRate(String(Number(res.data.gst_rate ?? 0)));
            } catch (err) {
                console.error("Failed to load settings:", err);
                setMessage({
                    type: "error",
                    text: "Setting load nahi ho payi. Backend URL ya token check karo.",
                });
            } finally {
                setLoading(false);
            }
        };
        loadSettings();
    },[]);

    const handleSave = async (e) => {
        e.preventDefault();
        const numericRate = Number(gstRate);
        
        if (Number.isNaN(numericRate) || numericRate < 0 || numericRate > 28) {
            setMessage({
                type: "error",
                text: "GST rate 0 se 28 ke beech hona chachiye.",
            });
            return;
        }
        try {
            setSaving(true);
            setMessage({ type: "", text: ""});
            const res = apiClient.patch("/admin/settings/",{
                gst_rate: numericRate,
            });
            setGstRate(String(Number(res.data.gst_rate ?? 0)));
            setMessage({
                type:"success",
                text: `GST rate updated to ${Number(res.data.gst_rate)}%!`,
            });
        } catch (err) {
            console.error("Failed to update GST:". err);
            setMessage({
                type:"error",
                text: err.response?.data?.error?.message || "GST rate update karne mein error aaya.",
            });
        } finally{
            setSaving(false);
        }
    };

    if (loading) {
        return(
            <p className="text-center text-gray-500 py-10 text-sm">
                Loading settings...
            </p>
        );
    }

    return (
    <div className="max-w-lg bg-white rounded-2xl border border-gray-200 shadow-xs p-6">
      <h2 className="text-lg font-bold text-gray-900">Restaurant Settings</h2>
      {restaurantName && (
        <p className="text-xs text-gray-500 mt-0.5">{restaurantName}</p>
      )}

      <form onSubmit={handleSave} className="mt-5 flex flex-col gap-4">
        <div>
          <label className="block text-sm font-semibold text-gray-800 mb-1.5">
            GST Rate (%)
          </label>
          <div className="flex gap-2 mb-2.5">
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
            max="28"
            value={gstRate}
            onChange={(e) => setGstRate(e.target.value)}
            placeholder="e.g. 5"
            className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <p className="text-xs text-gray-500 mt-1.5">
            Ye rate saare naye orders par apply hoga (0% rakhne par GST hide ho
            jayega).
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
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </form>
    </div>
  );
};

export default SettingsManagement;