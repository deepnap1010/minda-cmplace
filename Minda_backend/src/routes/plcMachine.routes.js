// Minda_backend/src/routes/plcMachine.routes.js
import { Router } from "express";
import {
  getPlcMachines,
  setPlcMachine,
  deletePlcMachine,
} from "../controller/plcMachine.controller.js";

const router = Router();

router.get("/", getPlcMachines);
router.put("/", setPlcMachine);
router.delete("/:deviceId", deletePlcMachine);

export default router;