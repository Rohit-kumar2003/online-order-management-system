import apiClient from "./client";

export const loginStaff = async (username, password) => {
    const response = await apiClient.post("/admin/auth/login/", {
        username,
        password,
    });
    return response.data;
};

export const logoutStaff = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
}