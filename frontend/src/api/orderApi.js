import apiClient from "./client";

const authHeaders = () => {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Saare orders fetch karne ke liye
export const fetchOrders = async (statusFilter = "") => {
  const url = statusFilter
    ? `/admin/orders/?status=${statusFilter}`
    : "/admin/orders/";
  const response = await apiClient.get(url, { headers: authHeaders() });
  return response.data;
};

// Cash payment confirm karne ke liye (dedicated endpoint)
export const confirmCashPayment = async (orderId) => {
  const response = await apiClient.post(
    `/admin/orders/${orderId}/confirm-cash/`,
    {},
    { headers: authHeaders() }
  );
  return response.data;
};

// Order status update karne ke liye (PREPARING / READY / COMPLETED)
export const updateOrderStatus = async (orderId, newStatus) => {
  const response = await apiClient.patch(
    `/admin/orders/${orderId}/status/`,
    { status: newStatus },
    { headers: authHeaders() }
  );
  return response.data;
};