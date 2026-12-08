import asyncHandler from "../utils/asyncHandler.js";
import apiResponse from "../utils/apiResponse.js";
import prisma from "../db/db.js";

// all metrics are computed from real database records with aggregation.
// winning values are ESTIMATES from auction outcomes — no completed
// payments exist until payment gateway integration.
const getDashboardStats = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;

    // ── buyer metrics ──────────────────────────────────────────────────────

    const bidsPlaced = await prisma.bid.count({
        where: { userId }
    });

    const participatedAuctions = await prisma.bid.findMany({
        where: { userId },
        distinct: ["auctionId"],
        select: { auctionId: true }
    });

    const auctionsWon = await prisma.auction.count({
        where: {
            winnerId: userId,
            status: "ENDED"
        }
    });

    // estimated value of auctions won — the final price of each won auction.
    // this is NOT completed spending: no payment has been processed.
    const winningValue = await prisma.auction.aggregate({
        where: {
            winnerId: userId,
            status: "ENDED"
        },
        _sum: {
            currentPrice: true
        }
    });

    // ── seller metrics ─────────────────────────────────────────────────────

    const totalListed = await prisma.auction.count({
        where: { sellerId: userId }
    });

    const activeAuctions = await prisma.auction.count({
        where: { sellerId: userId, status: "ACTIVE" }
    });

    const upcomingAuctions = await prisma.auction.count({
        where: { sellerId: userId, status: "UPCOMING" }
    });

    const endedAuctions = await prisma.auction.count({
        where: { sellerId: userId, status: "ENDED" }
    });

    const soldAuctions = await prisma.auction.count({
        where: {
            sellerId: userId,
            status: "ENDED",
            winnerId: { not: null }
        }
    });

    const totalBidsReceived = await prisma.bid.count({
        where: {
            auction: { sellerId: userId }
        }
    });

    // estimated sales value — the final price of each sold auction.
    // this is NOT completed earnings: no payment has been processed.
    const salesValue = await prisma.auction.aggregate({
        where: {
            sellerId: userId,
            status: "ENDED",
            winnerId: { not: null }
        },
        _sum: {
            currentPrice: true
        }
    });

    // ── recent activity ────────────────────────────────────────────────────

    const recentBids = await prisma.bid.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
            id: true,
            amount: true,
            createdAt: true,
            auction: {
                select: {
                    id: true,
                    title: true,
                    status: true
                }
            }
        }
    });

    const recentAuctions = await prisma.auction.findMany({
        where: { sellerId: userId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
            id: true,
            title: true,
            status: true,
            currentPrice: true,
            createdAt: true
        }
    });

    // merge into one chronological activity feed
    const activity = [
        ...recentBids.map((bid) => ({
            type: "BID_PLACED" as const,
            id: bid.id,
            amount: bid.amount,
            createdAt: bid.createdAt,
            auctionId: bid.auction.id,
            auctionTitle: bid.auction.title,
            auctionStatus: bid.auction.status
        })),
        ...recentAuctions.map((auction) => ({
            type: "AUCTION_CREATED" as const,
            id: auction.id,
            amount: auction.currentPrice,
            createdAt: auction.createdAt,
            auctionId: auction.id,
            auctionTitle: auction.title,
            auctionStatus: auction.status
        }))
    ]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 8);

    return res.status(200).json(
        new apiResponse(200, {
            buyer: {
                bidsPlaced,
                auctionsParticipated: participatedAuctions.length,
                auctionsWon,
                estimatedWinningValue: winningValue._sum.currentPrice ?? 0
            },
            seller: {
                totalListed,
                activeAuctions,
                upcomingAuctions,
                endedAuctions,
                soldAuctions,
                totalBidsReceived,
                estimatedSalesValue: salesValue._sum.currentPrice ?? 0
            },
            recentActivity: activity,
            payments: {
                // no completed payments exist in the database —
                // payment gateway integration is pending
                completedEarnings: 0,
                completedSpending: 0,
                note: "Winning values are auction outcome estimates. Completed payment tracking will be added with payment gateway integration."
            }
        }, "Dashboard stats fetched successfully")
    );
});

export { getDashboardStats };
