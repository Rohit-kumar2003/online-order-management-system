import apiClient from "./client";

const authHeaders = () => {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const fetchTables = async () => {
  const response = await apiClient.get("/admin/tables/", {
    headers: authHeaders(),
  });
  return response.data;
};

export const createTable = async (tableCode) => {
  const response = await apiClient.post(
    "/admin/tables/",
    { table_code: tableCode },
    { headers: authHeaders() }
  );
  return response.data;
};

export const toggleTableStatus = async (tableId, isActive) => {
  const response = await apiClient.patch(
    `/admin/tables/${tableId}/`,
    { is_active: isActive },
    { headers: authHeaders() }
  );
  return response.data;
};

export const getTableQrImageBlob = async (tableId) => {
  const response = await apiClient.get(`/admin/tables/${tableId}/qr-image/`, {
    headers: authHeaders(),
    responseType: "blob",
  });
  return response.data;
};