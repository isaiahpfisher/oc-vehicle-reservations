import apiClient from "./services.js";

const driverSignUpServices = {
  getMine() {
    return apiClient.get("me/driver");
  },

  createMine(payload) {
    return apiClient.post("me/driver", payload);
  },

  updateMine(payload) {
    return apiClient.put("me/driver", payload);
  },
};

export default driverSignUpServices;
