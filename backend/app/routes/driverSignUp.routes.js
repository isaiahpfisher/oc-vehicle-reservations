import { Router } from "express";
import driverSignUpController from "../controllers/driverSignUp.controller.js";
import { authenticate } from "../authorization/authorization.js";

const router = Router();

router.get("/driver", [authenticate], driverSignUpController.findMine);
router.post("/driver", [authenticate], driverSignUpController.create);
router.put("/driver", [authenticate], driverSignUpController.update);

export default router;
