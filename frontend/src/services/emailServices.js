import apiClient from "./services.js";

const emailServices = {
  getEmails(requestId) {
    return apiClient.get(`requests/${requestId}/emails`);
  },

  sendEmail(requestId, payload) {
    return apiClient.post(`requests/${requestId}/emails`, payload);
  },
};

export default emailServices;
