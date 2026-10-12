
import express from "express";
import { voiceAssistant } from "../controllers/voiceAssistantController.js";

const router = express.Router();

router.post("/", voiceAssistant);

export default router;
