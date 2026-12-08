
import cron from "node-cron";
import prisma from "../db/db.js";
import { io } from "../socket/socket.js";


const activateAuctions = async () => {

    const now = new Date();

    const auctions = await prisma.auction.findMany({
        where: {
            status: "UPCOMING",
            startTime: {
                lte: now
            }
        },
        select: {
            id: true
        }
    });

    for (const auction of auctions) {

        const result = await prisma.auction.updateMany({
            where: {
                id: auction.id,
                status: "UPCOMING"
            },
            data: {
                status: "ACTIVE"
            }
        });

        if (result.count > 0) {

            io.to(`auction-${auction.id}`)
                .to("auctions")
                .emit("auctionStatusChanged", {
                    auctionId: auction.id,
                    status: "ACTIVE"
                });
        }
    }
};


const endAuctions = async () => {

    const now = new Date();

    const auctions = await prisma.auction.findMany({
        where: {
            status: "ACTIVE",
            endTime: {
                lte: now
            }
        },
        select: {
            id: true
        },
        take: 100
    });

    for (const auction of auctions) {

        const endedAuction = await prisma.$transaction(async (tx) => {

            const lockedAuction = await tx.$queryRaw<{ id: string }[]>`
                SELECT "id"
                FROM "Auction"
                WHERE "id" = ${auction.id}
                AND "status" = 'ACTIVE'
                AND "endTime" <= NOW()
                FOR UPDATE
            `;

            if (lockedAuction.length === 0) {
                return null;
            }

            const highestBid = await tx.bid.findFirst({
                where: {
                    auctionId: auction.id
                },
                orderBy: [
                    {
                        amount: "desc"
                    },
                    {
                        createdAt: "asc"
                    }
                ],
                select: {
                    userId: true
                }
            });

            return await tx.auction.update({
                where: {
                    id: auction.id
                },
                data: {
                    status: "ENDED",
                    winnerId: highestBid?.userId ?? null
                }
            });
        });

        if (endedAuction) {

            io.to(`auction-${auction.id}`)
                .to("auctions")
                .emit("auctionStatusChanged", {
                    auctionId: auction.id,
                    status: "ENDED"
                });
        }
    }
};


const startAuctionScheduler = () => {

    cron.schedule("* * * * * *", async () => {

        try {

            await activateAuctions();
            await endAuctions();

        } catch (error) {
            console.error("Auction Scheduler Error:", error);
        }

    });

};


export default startAuctionScheduler;
