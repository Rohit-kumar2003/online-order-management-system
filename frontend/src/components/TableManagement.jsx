import { useEffect, useState, useCallback } from "react";
import { jsPDF } from "jspdf";
import {
  fetchTables,
  createTable,
  toggleTableStatus,
  getTableQrImageBlob,
} from "../api/tableApi";

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

const TableManagement = () => {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableCode, setTableCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [qrPreview, setQrPreview] = useState(null);

  // Bulk create state
  const [prefix, setPrefix] = useState("T-");
  const [rangeStart, setRangeStart] = useState(1);
  const [rangeEnd, setRangeEnd] = useState(5);
  const [bulkCreating, setBulkCreating] = useState(false);

  // Status toggle & selection state
  const [togglingId, setTogglingId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadTables = useCallback(async () => {
    try {
      const data = await fetchTables();
      const list = Array.isArray(data)
        ? data
        : data.tables || data.results || [];
      setTables(list);
      setError("");
    } catch (err) {
      console.error("Tables load failed:", err);
      setError("Tables load nahi ho paye.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timerId = setTimeout(() => {
      void loadTables();
    }, 0);

    return () => clearTimeout(timerId);
  }, [loadTables]);

  useEffect(() => {
    return () => {
      if (qrPreview?.url) URL.revokeObjectURL(qrPreview.url);
    };
  }, [qrPreview]);

  const showSuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(""), 3500);
  };

  // Single table create
  const handleCreateTable = async (e) => {
    e.preventDefault();
    const cleaned = tableCode.trim().toUpperCase();
    if (!cleaned) return;

    try {
      setSubmitting(true);
      setError("");
      await createTable(cleaned);
      setTableCode("");
      await loadTables();
      showSuccess(`Table ${cleaned} added.`);
    } catch (err) {
      console.error("Create table failed:", err);
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.table_code?.[0] ||
          "Table add nahi ho paya. Duplicate table code check karo."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // 2. Bulk create by range
  const handleBulkCreate = async (e) => {
    e.preventDefault();
    const start = Number(rangeStart);
    const end = Number(rangeEnd);
    const cleanPrefix = prefix.trim().toUpperCase();

    if (Number.isNaN(start) || Number.isNaN(end) || start > end) {
      setError("Start number End number se chhota ya barabar hona chahiye.");
      return;
    }
    if (end - start + 1 > 50) {
      setError("Ek baar mein maximum 50 tables create kar sakte ho.");
      return;
    }

    try {
      setBulkCreating(true);
      setError("");
      let created = 0;
      let skipped = 0;

      for (let i = start; i <= end; i++) {
        const code = `${cleanPrefix}${i}`;
        try {
          await createTable(code);
          created++;
        } catch {
          // Duplicate ya already existing table skip kar do
          skipped++;
        }
      }

      await loadTables();
      showSuccess(
        `Bulk create done: ${created} added${skipped ? `, ${skipped} skipped (already exist)` : ""}.`
      );
    } finally {
      setBulkCreating(false);
    }
  };

  // 1. Deactivate / Activate table QR
  const handleToggleActive = async (table) => {
    try {
      setTogglingId(table.id);
      setError("");
      const updated = await toggleTableStatus(table.id, !table.is_active);
      setTables((prev) =>
        prev.map((t) =>
          t.id === table.id
            ? { ...t, is_active: updated.is_active ?? !table.is_active }
            : t
        )
      );
    } catch (err) {
      console.error("Status toggle failed:", err);
      setError("Table status update nahi ho paya. Backend PATCH endpoint check karo.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleViewQr = async (table) => {
    try {
      setError("");
      const blob = await getTableQrImageBlob(table.id);
      const url = URL.createObjectURL(blob);
      const menuLink = `${window.location.origin}/menu?table=${table.qr_token}`;
      if (qrPreview?.url) URL.revokeObjectURL(qrPreview.url);
      setQrPreview({ tableCode: table.table_code, url, menuLink });
    } catch (err) {
      console.error("QR load failed:", err);
      setError("QR image load nahi ho paya.");
    }
  };

  const handleDownloadQr = () => {
    if (!qrPreview) return;
    const link = document.createElement("a");
    link.href = qrPreview.url;
    link.download = `table-${qrPreview.tableCode}-qr.png`;
    link.click();
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllActive = () => {
    const activeIds = tables.filter((t) => t.is_active).map((t) => t.id);
    if (selectedIds.length === activeIds.length && activeIds.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(activeIds);
    }
  };

  // 3. Bulk Download PDF (4 QR per A4 page, 2x2 grid)
  const handleDownloadBulkPdf = async () => {
    const targetTables =
      selectedIds.length > 0
        ? tables.filter((t) => selectedIds.includes(t.id))
        : tables.filter((t) => t.is_active);

    if (targetTables.length === 0) {
      setError("PDF ke liye kam se kam 1 active table select karo.");
      return;
    }

    try {
      setExportingPdf(true);
      setError("");

      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 12;
      const gap = 8;
      const cardWidth = (pageWidth - margin * 2 - gap) / 2;
      const cardHeight = (pageHeight - margin * 2 - gap) / 2;
      const qrSize = 65;

      for (let idx = 0; idx < targetTables.length; idx++) {
        const table = targetTables[idx];
        const positionOnPage = idx % 4;

        if (idx > 0 && positionOnPage === 0) {
          doc.addPage();
        }

        const col = positionOnPage % 2;
        const row = Math.floor(positionOnPage / 2);
        const x = margin + col * (cardWidth + gap);
        const y = margin + row * (cardHeight + gap);

        // Cut-friendly card border
        doc.setDrawColor(180);
        doc.setLineDashPattern([2, 2], 0);
        doc.rect(x, y, cardWidth, cardHeight);
        doc.setLineDashPattern([], 0);

        // Heading
        doc.setFont("helvetica", "bold");
        doc.setFontSize(18);
        doc.setTextColor(20);
        doc.text(`Table ${table.table_code}`, x + cardWidth / 2, y + 18, {
          align: "center",
        });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(100);
        doc.text("Scan to view menu & order", x + cardWidth / 2, y + 26, {
          align: "center",
        });

        // QR Image
        const blob = await getTableQrImageBlob(table.id);
        const dataUrl = await blobToDataUrl(blob);
        const qrX = x + (cardWidth - qrSize) / 2;
        const qrY = y + 36;
        doc.addImage(dataUrl, "PNG", qrX, qrY, qrSize, qrSize);

        // Footer label
        doc.setFontSize(9);
        doc.setTextColor(120);
        doc.text(
          table.is_active ? "Active QR" : "Inactive QR",
          x + cardWidth / 2,
          y + cardHeight - 12,
          { align: "center" }
        );
      }

      doc.save("tables-qr-codes.pdf");
      showSuccess(`${targetTables.length} QR codes PDF mein download ho gaye.`);
    } catch (err) {
      console.error("Bulk PDF export failed:", err);
      setError("PDF generate nahi ho paya.");
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header + Bulk PDF button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Tables & QR Codes</h2>
          <p className="text-xs text-gray-500">
            Add dining tables, toggle QR status, and print 4 QR codes per A4 PDF page
          </p>
        </div>

        <button
          onClick={handleDownloadBulkPdf}
          disabled={exportingPdf || tables.length === 0}
          className="px-4 py-2 bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition cursor-pointer whitespace-nowrap"
        >
          {exportingPdf
            ? "Generating PDF..."
            : `Download PDF (${selectedIds.length > 0 ? selectedIds.length : "All Active"})`}
        </button>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="px-3 py-2 rounded-lg bg-green-50 border border-green-200 text-xs text-green-700">
          {successMsg}
        </div>
      )}

      {/* Single Add Table Form */}
      <form
        onSubmit={handleCreateTable}
        className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          placeholder="Single Table Code (e.g. T-1, VIP-1)"
          value={tableCode}
          onChange={(e) => setTableCode(e.target.value)}
          required
          className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
        >
          {submitting ? "Adding..." : "+ Add Table"}
        </button>
      </form>

      {/* Bulk Range Create Form */}
      <form
        onSubmit={handleBulkCreate}
        className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">
          Bulk Range:
        </span>
        <input
          type="text"
          placeholder="Prefix (T-)"
          value={prefix}
          onChange={(e) => setPrefix(e.target.value)}
          className="sm:w-28 px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <input
          type="number"
          min="1"
          placeholder="From"
          value={rangeStart}
          onChange={(e) => setRangeStart(e.target.value)}
          required
          className="sm:w-24 px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <span className="text-xs text-gray-500 text-center">to</span>
        <input
          type="number"
          min="1"
          placeholder="To"
          value={rangeEnd}
          onChange={(e) => setRangeEnd(e.target.value)}
          required
          className="sm:w-24 px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <button
          type="submit"
          disabled={bulkCreating}
          className="sm:ml-auto px-5 py-2 bg-orange-100 hover:bg-orange-200 text-orange-800 disabled:opacity-50 text-xs font-semibold rounded-xl transition cursor-pointer whitespace-nowrap"
        >
          {bulkCreating ? "Creating..." : "Create Range"}
        </button>
      </form>

      {/* Select All Toggle */}
      {tables.length > 0 && (
        <div className="flex items-center justify-between text-xs text-gray-600 px-1">
          <button
            type="button"
            onClick={toggleSelectAllActive}
            className="font-semibold text-orange-600 hover:underline cursor-pointer"
          >
            {selectedIds.length > 0 ? "Clear Selection" : "Select All Active"}
          </button>
          <span>{selectedIds.length} selected</span>
        </div>
      )}

      {/* Tables Grid */}
      {loading ? (
        <p className="text-center text-gray-500 py-8 text-sm">
          Loading tables...
        </p>
      ) : tables.length === 0 ? (
        <p className="text-center text-gray-500 py-8 text-sm">
          Abhi koi table add nahi hai. Upar se pehla table banao.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {tables.map((table) => (
            <div
              key={table.id}
              className={`bg-white rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                table.is_active
                  ? "border-gray-200"
                  : "border-gray-200 opacity-65 bg-gray-50"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(table.id)}
                  onChange={() => toggleSelect(table.id)}
                  className="w-4 h-4 accent-orange-600 cursor-pointer"
                />
                <div className="min-w-0">
                  <p className="font-bold text-sm text-gray-900">
                    {table.table_code}
                  </p>
                  <span
                    className={`inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      table.is_active
                        ? "bg-green-100 text-green-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {table.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleToggleActive(table)}
                  disabled={togglingId === table.id}
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-xl transition cursor-pointer disabled:opacity-50 ${
                    table.is_active
                      ? "bg-red-50 text-red-700 hover:bg-red-100"
                      : "bg-green-50 text-green-700 hover:bg-green-100"
                  }`}
                >
                  {togglingId === table.id
                    ? "..."
                    : table.is_active
                      ? "Deactivate"
                      : "Activate"}
                </button>
                <button
                  onClick={() => handleViewQr(table)}
                  className="px-3 py-1.5 text-[11px] font-semibold bg-gray-900 hover:bg-gray-800 text-white rounded-xl transition cursor-pointer whitespace-nowrap"
                >
                  View QR
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* QR Preview Modal */}
      {qrPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-xs w-full flex flex-col items-center gap-4 shadow-xl">
            <h3 className="font-bold text-base text-gray-900">
              Table {qrPreview.tableCode} QR
            </h3>
            <img
              src={qrPreview.url}
              alt={`QR for ${qrPreview.tableCode}`}
              className="w-56 h-56 object-contain border border-gray-200 rounded-xl p-2"
            />
            <p className="text-[11px] text-gray-500 break-all text-center">
              {qrPreview.menuLink}
            </p>
            <div className="flex gap-2 w-full">
              <button
                onClick={handleDownloadQr}
                className="flex-1 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Download PNG
              </button>
              <button
                onClick={() => setQrPreview(null)}
                className="flex-1 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TableManagement;