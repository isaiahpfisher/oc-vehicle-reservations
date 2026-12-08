import { Router } from "express";
import vehicleRequestController from "../controllers/vehicleRequest.controller.js";
import requestEmailController from "../controllers/requestEmail.controller.js";
import { authenticate, authenticateAreaAdmin } from "../authorization/authorization.js";

const router = Router();

router.get("/me/requests", [authenticate], vehicleRequestController.findMine);
router.get("/requests", [authenticateAreaAdmin], vehicleRequestController.findAll);
router.post("/requests", [authenticate], vehicleRequestController.create);
router.get("/requests/:requestId", [authenticate], vehicleRequestController.findOne);
router.put("/requests/:requestId", [authenticate], vehicleRequestController.update);
router.get("/requests/:requestId/emails", [authenticate], requestEmailController.list);
router.post("/requests/:requestId/emails", [authenticate], requestEmailController.create);
router.get(
  "/requests/:requestId/vehicle-options",
  [authenticateAreaAdmin],
  vehicleRequestController.vehicleOptions,
);

export default router;
