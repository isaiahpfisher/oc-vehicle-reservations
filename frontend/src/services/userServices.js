import apiClient from "./services.js";

const userServices = {
  getUsers() {
    return apiClient.get("users");
  },

  getUser(userId) {
    return apiClient.get(`users/${userId}`);
  },

  /** Replace a user's roles: `roles` is `[{ role, areaId? }]`. Name and email are not editable. */
  updateUserRoles(userId, roles) {
    return apiClient.put(`users/${userId}`, { roles });
  },

  /** Feature 24 (US-24.2): set or clear (`null`) the area a user's new requests start in. Admins only. */
  updateUserDefaultArea(userId, defaultAreaId) {
    return apiClient.put(`users/${userId}`, { defaultAreaId });
  },

  deleteUser(userId) {
    return apiClient.delete(`users/${userId}`);
  },
};

export default userServices;
