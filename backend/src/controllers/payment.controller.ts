import asyncHandler from "../utils/asyncHandler.js";
import apiError from "../utils/apiError.js";
import apiResponse from "../utils/apiResponse.js";
import prisma from "../db/db.js";


const adminCreditWallet = asyncHandler(async (req, res) => {
    const { userId, amount, description } = req.body;

    const creditAmount = Number(amount);

    if (!userId || !Number.isSafeInteger(creditAmount) || creditAmount <= 0) {
        throw new apiError(400, "Valid userId and amount are required");
    }

    if (description !== undefined && (typeof description !== "string" || description.length > 200)) {
        throw new apiError(400, "Description must be a string of at most 200 characters");
    }

    // balance change and transaction record are created atomically
    const updatedWallet = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
            SELECT "id" FROM "Wallet"
            WHERE "userId" = ${userId}
            FOR UPDATE
        `;

        const wallet = await tx.wallet.findUnique({
            where: { userId }
        });

        if (!wallet) {
            throw new apiError(404, "Wallet Not Found");
        }

        const credited = await tx.wallet.update({
            where: { id: wallet.id },
            data: {
                balance: {
                    increment: creditAmount
                }
            }
        });

        await tx.walletTransaction.create({
            data: {
                walletId: wallet.id,
                type: "CREDIT",
                amount: creditAmount,
                description: description?.trim() || "Admin wallet credit"
            }
        });

        return credited;
    });

    return res
        .status(200)
        .json(new apiResponse(200, updatedWallet, "Wallet Credited Successfully"));
});

const adminDebitWallet = asyncHandler(async (req, res) => {
    const { userId, amount, description } = req.body;

    const debitAmount = Number(amount);

    if (!userId || !Number.isSafeInteger(debitAmount) || debitAmount <= 0) {
        throw new apiError(400, "Valid userId and amount are required");
    }

    if (description !== undefined && (typeof description !== "string" || description.length > 200)) {
        throw new apiError(400, "Description must be a string of at most 200 characters");
    }

    // balance change and transaction record are created atomically
    const updatedWallet = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
            SELECT "id" FROM "Wallet"
            WHERE "userId" = ${userId}
            FOR UPDATE
        `;

        const wallet = await tx.wallet.findUnique({
            where: { userId }
        });

        if (!wallet) {
            throw new apiError(404, "Wallet Not Found");
        }

        const debited = await tx.wallet.updateMany({
            where: {
                id: wallet.id,
                balance: {
                    gte: debitAmount
                }
            },
            data: {
                balance: {
                    decrement: debitAmount
                }
            }
        });

        if (debited.count === 0) {
            throw new apiError(400, "Insufficient Wallet Balance");
        }

        await tx.walletTransaction.create({
            data: {
                walletId: wallet.id,
                type: "DEBIT",
                amount: debitAmount,
                description: description?.trim() || "Admin wallet debit"
            }
        });

        const finalWallet = await tx.wallet.findUnique({
            where: { id: wallet.id }
        });

        return finalWallet;
    });

    return res
        .status(200)
        .json(new apiResponse(200, updatedWallet, "Wallet Debited Successfully"));
});

const getWalletBalance = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;

    const wallet = await prisma.wallet.findUnique({
        where: { userId },
        select: {
            balance: true
        }
    });

    if (!wallet) {
        throw new apiError(404, "Wallet Not Found");
    }

    return res.status(200).json(new apiResponse(200, wallet, "Wallet Balance Fetched Successfully"));
});

const getMyWallet = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;

    const {
        page = "1"
    } = req.query;

    const limit = 10;
    const pageNumber = Number(page);

    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
        throw new apiError(400, "Invalid page number");
    }

    const wallet = await prisma.wallet.findUnique({
        where: { userId },
        select: {
            id: true,
            balance: true,
            transactions: {
                orderBy: {
                    createdAt: "desc"
                },
                skip: (pageNumber - 1) * limit,
                take: limit,
                select: {
                    id: true,
                    type: true,
                    amount: true,
                    description: true,
                    createdAt: true
                }
            }
        }
    });

    if (!wallet) {
        throw new apiError(404, "Wallet Not Found");
    }

    const totalTransactions = await prisma.walletTransaction.count({
        where: {
            walletId: wallet.id
        }
    });

    const skip = (pageNumber - 1) * limit;

    return res.status(200).json(
        new apiResponse(200, {
            balance: wallet.balance,
            transactions: wallet.transactions,
            pagination: {
                currentPage: pageNumber,
                hasNextPage: skip + wallet.transactions.length < totalTransactions,
                hasPreviousPage: pageNumber > 1
            }
        }, "Wallet Fetched Successfully")
    );
});





export { adminCreditWallet, adminDebitWallet, getWalletBalance, getMyWallet  };