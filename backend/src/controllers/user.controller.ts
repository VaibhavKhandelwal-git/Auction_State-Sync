import asyncHandler from "../utils/asyncHandler.js";
import prisma from "../db/db.js";
import apiError from "../utils/apiError.js";
import apiResponse from "../utils/apiResponse.js";
import { uploadToCloudinary, deleteFromCloudinary } from "../utils/cloudinary.js";

const updateProfilePic = asyncHandler(async (req, res) => {
    const profilePic = req.file?.path;

    if (!profilePic) {
        throw new apiError(400, "Profile picture is required");
    }

    const cloudinaryFile = await uploadToCloudinary(profilePic);

    if (!cloudinaryFile) {
        throw new apiError(500, "Failed to upload profile picture");
    }

    const currentUser = (req as any).user;
    let user;

    try {
        user = await prisma.user.update({
            where: { id: currentUser.id },
            data: {
                profilePicture: cloudinaryFile.secure_url,
                cloudinaryPublicId: cloudinaryFile.public_id
            },
            omit: {
                password: true,
                refreshToken: true
            }
        });
    } catch (error) {
        await deleteFromCloudinary(cloudinaryFile.public_id);
        throw error;
    }

    if (currentUser.cloudinaryPublicId) {
        await deleteFromCloudinary(currentUser.cloudinaryPublicId);
    }

    return res.status(200).json(new apiResponse(200, user, "Profile picture updated successfully"));
});

// update fullName and username — email and password are not editable here
const updateProfile = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;
    const { fullName, username } = req.body;

    if (fullName === undefined && username === undefined) {
        throw new apiError(400, "At least one field is required to update");
    }

    let trimmedFullName: string | undefined;
    let trimmedUsername: string | undefined;

    if (fullName !== undefined) {
        if (typeof fullName !== "string" || !fullName?.trim() || fullName.trim().length > 100) {
            throw new apiError(400, "Full name must be a non-empty string of at most 100 characters");
        }
        trimmedFullName = fullName.trim();
    }

    if (username !== undefined) {
        if (
            typeof username !== "string" ||
            !/^[a-zA-Z0-9_]{3,30}$/.test(username)
        ) {
            throw new apiError(400, "Username must be 3-30 characters (letters, numbers, underscore only)");
        }
        trimmedUsername = username;
    }

    if (trimmedUsername) {
        const existing = await prisma.user.findFirst({
            where: {
                username: trimmedUsername,
                id: { not: userId }
            }
        });

        if (existing) {
            throw new apiError(400, "Username is already taken");
        }
    }

    try {
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                ...(trimmedFullName !== undefined && { fullName: trimmedFullName }),
                ...(trimmedUsername !== undefined && { username: trimmedUsername })
            },
            omit: {
                password: true,
                refreshToken: true
            }
        });

        return res.status(200).json(
            new apiResponse(200, updatedUser, "Profile updated successfully")
        );
    } catch (error: unknown) {
        // concurrent username claim hit the unique constraint
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            (error as { code: string }).code === "P2002"
        ) {
            throw new apiError(400, "Username is already taken");
        }
        throw error;
    }
});

// public seller profile — only non-private fields, no email or wallet data
const getPublicSellerProfile = asyncHandler(async (req, res) => {
    const { username } = req.params;

    if (typeof username !== "string" || !username?.trim()) {
        throw new apiError(400, "Invalid username");
    }

    const seller = await prisma.user.findUnique({
        where: { username: username.trim() },
        select: {
            id: true,
            username: true,
            fullName: true,
            profilePicture: true,
            createdAt: true
        }
    });

    if (!seller) {
        throw new apiError(404, "Seller not found");
    }

    const totalAuctions = await prisma.auction.count({
        where: { sellerId: seller.id, status: { not: "CANCELLED" } }
    });

    const activeAuctions = await prisma.auction.count({
        where: { sellerId: seller.id, status: "ACTIVE" }
    });

    const soldAuctions = await prisma.auction.count({
        where: {
            sellerId: seller.id,
            status: "ENDED",
            winnerId: { not: null }
        }
    });

    return res.status(200).json(
        new apiResponse(200, {
            ...seller,
            stats: {
                totalAuctions,
                activeAuctions,
                soldAuctions
            }
        }, "Seller profile fetched successfully")
    );
});

export { updateProfilePic, updateProfile, getPublicSellerProfile };
