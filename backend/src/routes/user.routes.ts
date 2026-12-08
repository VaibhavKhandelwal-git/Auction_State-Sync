import { Router } from "express";
import authMiddleware from "../middlewares/auth.middleware.js";
import optionalAuthMiddleware from "../middlewares/optional.middleware.js";
import upload from "../utils/multer.js";
import { updateProfilePic, updateProfile, getPublicSellerProfile } from "../controllers/user.controller.js";
import { getDashboardStats } from "../controllers/dashboard.controller.js";
import { getWalletBalance, getMyWallet } from "../controllers/payment.controller.js";

const router = Router();

// Profile
router.put("/profile/picture", authMiddleware, upload.single("profilePicture"), updateProfilePic);
router.patch("/profile", authMiddleware, updateProfile);

// Public seller profile (no auth required to view)
router.get("/seller/:username", optionalAuthMiddleware, getPublicSellerProfile);

// Dashboard stats
router.get("/dashboard/stats", authMiddleware, getDashboardStats);

// Wallet
router.get("/wallet/balance", authMiddleware, getWalletBalance);
router.get("/wallet", authMiddleware, getMyWallet);

export default router;
