import { Router } from "express";
import authMiddleware from "../middlewares/auth.middleware.js";
import {
    getWorkspaceHandler,
    getOperationsHandler,
    syncWorkspaceHandler,
    clearWorkspaceHandler,
    getWorkspaceStatusHandler,
} from "../controllers/workspace.controller.js";

const router = Router();

// All workspace routes require authentication.
// authMiddleware validates the access-token HTTP-only cookie and attaches
// req.user. The service layer then uses req.user.id as the ownership key,
// so a user can never reach another user's workspace.

router.get("/", authMiddleware, getWorkspaceHandler);
router.get("/status", authMiddleware, getWorkspaceStatusHandler);
router.get("/operations", authMiddleware, getOperationsHandler);
router.post("/sync", authMiddleware, syncWorkspaceHandler);
router.delete("/state", authMiddleware, clearWorkspaceHandler);

export default router;
