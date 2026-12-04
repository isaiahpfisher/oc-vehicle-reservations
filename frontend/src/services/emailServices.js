import apiClient from "./services.js";

const emailServices = {
  getReservationEmail(vehicleId) {
    return apiClient.get(`vehicles/${vehicleId}/reservation-email`);
  },

  updateReservationEmail(vehicleId, payload) {
    return apiClient.put(`vehicles/${vehicleId}/reservation-email`, payload);
  },

  getEmails(requestId) {
    return apiClient.get(`requests/${requestId}/emails`);
  },

  sendEmail(requestId, payload) {
    return apiClient.post(`requests/${requestId}/emails`, payload);
  },
};

export default emailServices;
