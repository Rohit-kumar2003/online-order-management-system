import apiClient from "./client";

const generateUUID = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback for HTTP on LAN IP (e.g., 192.168.x.x)
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const authHeaders = () => {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Restaurant ka public menu fetch karne ke liye
export const fetchMenu = async (restaurantId) => {
  const response = await apiClient.get("/menu/", {
    params: restaurantId ? { restaurant_id: restaurantId } : {},
  });
  return response.data;
};

// Cash Order create karne ke liye
export const createOrder = async (payload, idempotencyKey = generateUUID()) => {
  const response = await apiClient.post("/orders/", payload, {
    headers: {
      "Idempotency-Key": idempotencyKey,
    },
  });
  return response.data;
};

export const resolveTableByToken = async (qrToken) => {
  const response = await apiClient.get(`/tables/resolve/${qrToken}/`);
  return response.data;
};

export const toggleMenuStock = async (itemId, isInStock) => {
  const response = await apiClient.patch(
    `/admin/menu/${itemId}/stock/`,
    { is_in_stock: isInStock },
    { headers: authHeaders() }
  );
  return response.data;
};

export const createMenuItem = async (payload) => {
  const response = await apiClient.post("/admin/menu/", payload, {
    headers: authHeaders(),
  });
  return response.data;
};

export const deleteMenuItem = async (itemId) => {
  await apiClient.delete(`/admin/menu/${itemId}/`, {
    headers: authHeaders(),
  });
};

export const updateMenuItem = async (itemId, payload) => {
  const response = await apiClient.patch(`/admin/menu/${itemId}/`, payload, {
    headers: authHeaders(),
  });
  return response.data;
};

export const initiateOnlinePayment = async (orderId) => {
  const res = await apiClient.post(`/orders/${orderId}/pay/initiate/`);
  return res.data;
}

export const verifyOnlinePayment = async (orderId, payload) => {
  const res = await apiClient.post(`/orders/${orderId}/pay/verify/`, payload);
  return res.data;
}