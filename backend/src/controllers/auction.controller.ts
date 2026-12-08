import asyncHandler from "../utils/asyncHandler.js";
import apiError from "../utils/apiError.js";
import apiResponse from "../utils/apiResponse.js";
import prisma from "../db/db.js";
import { AuctionCategory } from "../../generated/prisma/enums.js";
import { uploadToCloudinary, deleteFromCloudinary } from "../utils/cloudinary.js";
import { io } from "../socket/socket.js";


const createAuction = asyncHandler(async (req, res) => {
    const { title, description, startingPrice, startTime, endTime, category, images } = req.body;

    if (
        typeof title !== "string" || !title?.trim() ||
        typeof description !== "string" || !description?.trim() ||
        startingPrice === undefined || startingPrice === null || startingPrice === "" ||
        !startTime || !endTime || !category
    ) {
        throw new apiError(400, "All fields are required");
    }

    if (!Array.isArray(images) || images.length < 4 || images.length > 6) {
        throw new apiError(400, "Auction must have between 4 and 6 images");
    }

    const price = Number(startingPrice);

    if (!Number.isFinite(price) || price < 250 || price > 1000000) {
        throw new apiError(400, "Starting price must be between ₹250 and ₹10 lakh");
    }

    const start = new Date(startTime);
    const end = new Date(endTime);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new apiError(400, "Invalid start or end time");
    }

    const now = Date.now();
    const duration = end.getTime() - start.getTime();

    if (start.getTime() < now + 15 * 60 * 1000) {
        throw new apiError(400, "Auction must be scheduled at least 15 minutes in advance");
    }

    if (duration < 10 * 1000 || duration > 23 * 60 * 60 * 1000) {
        throw new apiError(400, "Auction duration must be between 10 seconds and 23 hours");
    }

    // Validate category
    if (!Object.values(AuctionCategory).includes(category)) {
        throw new apiError(400, "Invalid auction category");
    }

    const sellerId = (req as any).user.id;

    const userAuction = await prisma.auction.create({
        data: {
            title: title.trim(),
            description: description.trim(),
            startingPrice: price,
            currentPrice: price,
            startTime: start,
            endTime: end,
            category: category as AuctionCategory,
            images,
            sellerId
        }
    });

    return res.status(201).json(
        new apiResponse(201, userAuction, "Auction created successfully")
    );
});

const uploadAuctionImage = asyncHandler(async (req, res) => {
    const image = req.file;

    if (!image) {
        throw new apiError(400, "Image is required");
    }

    const uploadedImage = await uploadToCloudinary(image.path);

    if (!uploadedImage) {
        throw new apiError(500, "Failed to upload image");
    }

    return res.status(200).json(
        new apiResponse(
            200,
            {
                url: uploadedImage.secure_url,
                publicId: uploadedImage.public_id
            },
            "Image uploaded successfully"
        )
    );
});

const updateAuction = asyncHandler(async (req, res) => {

    const { title, description, category } = req.body;
    const { id } = req.params;
    const sellerId = (req as any).user.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    // at least one field is provided
    if (title === undefined && description === undefined && category === undefined) {
        throw new apiError(400, "At least one field is required to update");
    }

    if (title !== undefined && (typeof title !== "string" || !title.trim())) {
        throw new apiError(400, "Title cannot be empty");
    }

    if (description !== undefined && (typeof description !== "string" || !description.trim())) {
        throw new apiError(400, "Description cannot be empty");
    }

    if (category !== undefined && !Object.values(AuctionCategory).includes(category)) {
        throw new apiError(400, "Invalid auction category");
    }

    const auction = await prisma.auction.findUnique({
        where: { id }
    });

    if (!auction) {
        throw new apiError(404, "Auction not found");
    }

    if (auction.sellerId !== sellerId) {
        throw new apiError(403, "Unauthorized Access");
    }

    if (auction.status === "ENDED" || auction.status === "CANCELLED") {
        throw new apiError(400, "This auction can no longer be updated");
    }

    //update based on condtions
    const updatedAuction = await prisma.auction.update({
        where: { id },
        data: {
            ...(title !== undefined && { title: title.trim() }),
            ...(description !== undefined && { description: description.trim() }),
            ...(category !== undefined && { category })
        }
    });

    io.to(`auction-${id}`).to("auctions")
        .emit("auctionDetailsUpdated", {
            auctionId: id,
            title: updatedAuction.title,
            description: updatedAuction.description,
            category: updatedAuction.category
        });

    return res.status(200).json(
        new apiResponse(200, updatedAuction, "Auction updated successfully")
    );
});

const updateAuctionPrice = asyncHandler(async (req, res) => {
    
    const { startingPrice } = req.body;
    const { id } = req.params;
    const sellerId = (req as any).user.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    if (
        startingPrice === undefined ||
        startingPrice === null ||
        startingPrice === ""
    ) {
        throw new apiError(400, "Starting price is required");
    }

    const price = Number(startingPrice);

    if (
        !Number.isFinite(price) ||
        !Number.isInteger(price) ||
        price < 250 ||
        price > 1000000
    ) {
        throw new apiError(400, "Starting price must be a whole number between ₹250 and ₹10 lakh");
    }

    // Perform database operations inside a transaction
    const updatedAuction = await prisma.$transaction(async (tx) => {

        // Lock the auction row
        await tx.$queryRaw`
            SELECT "id" FROM "Auction"
            WHERE "id" = ${id}
            FOR UPDATE
        `;

        const auction = await tx.auction.findUnique({
            where: { id }
        });

        if (!auction) {
            throw new apiError(404, "Auction not found");
        }

        if (auction.sellerId !== sellerId) {
            throw new apiError(403, "Unauthorized Access");
        }

        if (auction.status === "ENDED" || auction.status === "CANCELLED") {
            throw new apiError(400, "This auction can no longer be updated");
        }

        if (price >= Number(auction.startingPrice)) {
            throw new apiError(400, "New starting price must be lower than the current starting price");
        }

        // Check whether bids exist
        const bidCount = await tx.bid.count({
            where: { auctionId: id }
        });

        if (auction.status === "ACTIVE" && bidCount > 0) {
            throw new apiError(400, "Starting price cannot be reduced after bids have been placed");
        }

        // Update both prices
        const fAuction = await tx.auction.update({
            where: { id },
            data: {
                startingPrice: price,
                currentPrice: price
            }
        });

        return fAuction;
    });

    io.to(`auction-${id}`).to("auctions")
    .emit("auctionPriceUpdated", {
        auctionId: id,
        startingPrice: updatedAuction.startingPrice,
        currentPrice: updatedAuction.currentPrice
    });

    return res.status(200).json(
        new apiResponse(200,updatedAuction,"Auction starting price updated successfully")
    );
});

const updateAuctionTiming = asyncHandler(async (req, res) => {
    const { startTime, endTime } = req.body;
    const { id } = req.params;
    const sellerId = (req as any).user.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    if (!startTime || !endTime) {
        throw new apiError(400, "Start time and end time are required");
    }

    const start = new Date(startTime);
    const end = new Date(endTime);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new apiError(400, "Invalid start or end time");
    }

    const now = Date.now();

    if (start.getTime() < now + 15 * 60 * 1000) {
        throw new apiError(400, "Auction must be scheduled at least 15 minutes in advance");
    }

    const duration = end.getTime() - start.getTime();

    if (duration < 10 * 1000 || duration > 23 * 60 * 60 * 1000) {
        throw new apiError(400, "Auction duration must be between 10 seconds and 23 hours");
    }

    const auction = await prisma.auction.findUnique({
        where: { id }
    });

    if (!auction) {
        throw new apiError(404, "Auction not found");
    }

    if (auction.sellerId !== sellerId) {
        throw new apiError(403, "Unauthorized Access");
    }

    if (auction.status !== "UPCOMING") {
        throw new apiError(400, "Only upcoming auctions can be rescheduled");
    }

    const remainingTime = auction.startTime.getTime() - Date.now();

    if (remainingTime <= 5 * 60 * 1000) {
        throw new apiError(400, "Auction timing can no longer be changed");
    }

    const updatedAuction = await prisma.auction.update({
        where: { id },
        data: {
            startTime: start,
            endTime: end
        }
    });

    io.to(`auction-${id}`).to("auctions")
        .emit("auctionTimingUpdated", {
            auctionId: id,
            startTime: updatedAuction.startTime,
            endTime: updatedAuction.endTime
        });

    return res.status(200).json(new apiResponse(200, updatedAuction,"Auction timing updated successfully"));
});

const updateAuctionImages = asyncHandler(async (req, res) => {
    const { images } = req.body;
    const { id } = req.params;
    const sellerId = (req as any).user.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    if (!Array.isArray(images) || images.length < 4 || images.length > 6) {
        throw new apiError(400, "Auction must have between 4 and 6 images");
    }

    // Validate individual images
    for (const image of images) {
        if (
            typeof image !== "object" ||
            image === null ||
            Array.isArray(image) ||
            typeof image.url !== "string" ||
            !image.url.trim() ||
            typeof image.publicId !== "string" ||
            !image.publicId.trim()
        ) {
            throw new apiError(400, "Invalid image details");
        }
    }

    // Prevent duplicate images
    const publicIds = images.map(image => image.publicId);

    if (new Set(publicIds).size !== publicIds.length) {
        throw new apiError(400, "Duplicate images are not allowed");
    }

    const auction = await prisma.auction.findUnique({
        where: { id }
    });

    if (!auction) {
        throw new apiError(404, "Auction not found");
    }

    if (auction.sellerId !== sellerId) {
        throw new apiError(403, "Unauthorized Access");
    }

    if (auction.status !== "UPCOMING") {
        throw new apiError(400, "Images can only be updated before the auction starts");
    }

    const remainingTime = auction.startTime.getTime() - Date.now();

    if (remainingTime <= 5 * 60 * 1000) {
        throw new apiError(400, "Auction images can no longer be changed");
    }

    //old images 
    const oldImages = auction.images as {
        url: string;
        publicId: string;
    }[];

    // Find removed images
    const newPublicIds = new Set(publicIds);

    // Old vs new image check
    const removedImages = oldImages.filter(
        image => !newPublicIds.has(image.publicId)
    );

    const updatedAuction = await prisma.auction.update({
        where: { id },
        data: {
            images
        }
    });

    // removal of images from cloudinary
    for (const image of removedImages) {
        await deleteFromCloudinary(image.publicId);
    }

    io.to(`auction-${id}`).to("auctions")
        .emit("auctionImagesUpdated", {
            auctionId: id,
            images: updatedAuction.images
        });

    return res.status(200).json(
        new apiResponse(200,updatedAuction,"Auction images updated successfully"));
});

const deleteAuction = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const sellerId = (req as any).user.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    const auction = await prisma.auction.findUnique({
        where: { id }
    });

    if (!auction) {
        throw new apiError(404, "Auction not found");
    }

    if (auction.sellerId !== sellerId) {
        throw new apiError(403, "Unauthorized Access");
    }

    if (auction.status !== "UPCOMING") {
        throw new apiError(400, "Only upcoming auctions can be deleted");
    }

    const remainingTime = auction.startTime.getTime() - Date.now();

    if (remainingTime <= 5 * 60 * 1000) {
        throw new apiError(400, "Auction can no longer be deleted");
    }

    // Check whether bids exist, redundant check for future purposes
    const bidCount = await prisma.bid.count({
        where: { auctionId: id }
    });

    if (bidCount > 0) {
        throw new apiError(400, "Auction with bids cannot be deleted");
    }

    // Get existing images before deleting auction
    const images = auction.images as {
        url: string;
        publicId: string;
    }[];

    await prisma.auction.delete({
        where: { id }
    });

    // Delete images from Cloudinary
    for (const image of images) {
        await deleteFromCloudinary(image.publicId);
    }

    return res.status(200).json(new apiResponse(200, null, "Auction deleted successfully"));
});

const cancelAuction = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const sellerId = (req as any).user.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    const cancelledAuction = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
            SELECT "id" FROM "Auction"
            WHERE "id" = ${id}
            FOR UPDATE
        `;

        const auction = await tx.auction.findUnique({
            where: { id }
        });

        if (!auction) {
            throw new apiError(404, "Auction not found");
        }

        if (auction.sellerId !== sellerId) {
            throw new apiError(403, "Unauthorized Access");
        }

        if (auction.status === "UPCOMING") {
            const remainingTime = auction.startTime.getTime() - Date.now();

            if (remainingTime <= 0 || remainingTime > 5 * 60 * 1000) {
                throw new apiError(400, "Upcoming auctions can only be cancelled within the final 5 minutes before starting");
            }
        } else if (auction.status !== "ACTIVE") {
            throw new apiError(400, "This auction can no longer be cancelled");
        }

        // Check whether bids exist
        const bidCount = await tx.bid.count({
            where: { auctionId: id }
        });

        if (bidCount > 0) {
            throw new apiError(400, "Auction with bids cannot be cancelled");
        }

        const updatedAuction = await tx.auction.update({
            where: { id },
            data: {
                status: "CANCELLED"
            }
        });

        return updatedAuction;
    });

    io.to(`auction-${id}`).to("auctions")
        .emit("auctionStatusChanged", {
            auctionId: id,
            status: "CANCELLED"
        }
    );

    return res.status(200).json(new apiResponse(200, cancelledAuction, "Auction cancelled successfully"));
});

const getAuctionById = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const viewerId = (req as any).user?.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    // Fetch auction with seller details
    // include is used to fetch related data, in this case, the seller's details associated with the auction.
    // The select option is used to specify which fields of the seller we want to retrieve. 
    const auction = await prisma.auction.findUnique({
        where: { id },
        include: {
            seller: {
                select: {
                    id: true,
                    fullName: true,
                    username: true,
                    profilePicture: true
                }
            }
        }
    });

    if (!auction) {
        throw new apiError(404, "Auction not found");
    }

    if (
        auction.status === "CANCELLED" &&
        auction.sellerId !== viewerId
    ) {
        throw new apiError(404, "Auction not found");
    }

    return res.status(200).json(
        new apiResponse(200, auction, "Auction fetched successfully")
    );
});

const getAllAuctions = asyncHandler(async (req, res) => {
    const {
        category,
        status = "ACTIVE",
        search,
        sortBy,
        page = "1",
    } = req.query;

    const limit = 12;

    const minPrice = Number(req.query.minPrice ?? 0);
    const maxPrice = Number(req.query.maxPrice ?? 1000000);

    const pageNumber = Number(page);
    const limitNumber = limit;

    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
        throw new apiError(400, "Invalid page number");
    }

    if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice) || minPrice < 0 || maxPrice < minPrice) {
        throw new apiError(400, "Invalid price range");
    }
    
    //filtering auctions based on query params
    const where: any = {
        status: status,
        startingPrice: {
            gte: minPrice,
            lte: maxPrice
        }
    };

    if (category) {
        where.category = category;
    }

    if (search) {
        where.title = {
            contains: search,
            mode: "insensitive"
        };
    }

    // Sorting logic based on sortBy parameter
    let orderBy: any;

    if (sortBy === "asc") {
        if (status === "UPCOMING") {
            orderBy = { startTime: "asc" };
        } else {
            orderBy = { endTime: "asc" };
        }
    } else if (sortBy === "desc") {
        if (status === "UPCOMING") {
            orderBy = { startTime: "desc" };
        } else {
            orderBy = { endTime: "desc" };
        }
    } else if (sortBy === "priceLowToHigh") {
        orderBy = { startingPrice: "asc" };
    } else if (sortBy === "priceHighToLow") {
        orderBy = { startingPrice: "desc" };
    } else if (sortBy === "latest") {
        orderBy = { createdAt: "desc" };
    } else if (sortBy !== undefined) {
        throw new apiError(400, "Invalid sorting option");
    }

    const skip = (pageNumber - 1) * limitNumber;
    const take = limitNumber;

    const auctions = await prisma.auction.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
            seller: {
                select: {
                    id: true,
                    fullName: true,
                    username: true,
                    profilePicture: true
                }
            }
        }
    });

    const totalAuctions = await prisma.auction.count({where});

    return res.status(200).json(
    new apiResponse(200, {auctions,
        pagination: {
            currentPage: pageNumber,
            hasNextPage: skip + auctions.length < totalAuctions,
            hasPreviousPage: pageNumber > 1
        }
    }, "Auctions fetched successfully")
);
});

const getMyAuctions = asyncHandler(async (req, res) => {
    const sellerId = (req as any).user.id;

    const {
        status,
        sortBy = "latest",
        page = "1"
    } = req.query;

    const limit = 8;

    const pageNumber = Number(page);

    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
        throw new apiError(400, "Invalid page number");
    }

    // Filtering auctions based on status
    const where: any = {
        sellerId: sellerId
    };

    if (sortBy === "highestBid") {
        where.status = "ENDED";
    } else if (status) {
        where.status = status;
    }

    // Sorting auctions
    let orderBy: any;

    if (sortBy === "latest") {
        orderBy = { createdAt: "desc" };
    } else if (sortBy === "oldest") {
        orderBy = { createdAt: "asc" };
    } else if (sortBy === "highestBid") {
        orderBy = { currentPrice: "desc" };
    } else {
        throw new apiError(400, "Invalid sorting option");
    }

    const skip = (pageNumber - 1) * limit;

    const auctions = await prisma.auction.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
            winner: {
                select: {
                    id: true,
                    fullName: true,
                    username: true,
                    profilePicture: true
                }
            }
        }
    });

    const totalAuctions = await prisma.auction.count({ where });

    return res.status(200).json(
        new apiResponse(200, {
            auctions,
            pagination: {
                currentPage: pageNumber,
                hasNextPage: skip + auctions.length < totalAuctions,
                hasPreviousPage: pageNumber > 1
            }
        }, "Your auctions fetched successfully")
    );
});

const getMyWonAuctions = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;

    const {
        page = "1"
    } = req.query;

    const limit = 8;
    const pageNumber = Number(page);

    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
        throw new apiError(400, "Invalid page number");
    }

    // Fetch auctions won by the logged-in user
    const where = {
        winnerId: userId,
        status: "ENDED" as const
    };

    const skip = (pageNumber - 1) * limit;

    const auctions = await prisma.auction.findMany({
        where,
        orderBy: {
            endTime: "desc"
        },
        skip,
        take: limit,
        include: {
            seller: {
                select: {
                    id: true,
                    fullName: true,
                    username: true,
                    profilePicture: true
                }
            }
        }
    });

    const totalAuctions = await prisma.auction.count({ where });

    return res.status(200).json(
        new apiResponse(200, {
            auctions,
            pagination: {
                currentPage: pageNumber,
                hasNextPage: skip + auctions.length < totalAuctions,
                hasPreviousPage: pageNumber > 1
            }
        }, "Won auctions fetched successfully")
    );
});

const getMyParticipatedAuctions = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;

    const {
        page = "1"
    } = req.query;

    const limit = 8;
    const pageNumber = Number(page);

    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
        throw new apiError(400, "Invalid page number");
    }

    // Fetch auctions where the user has placed at least one bid
    const where = {
        bids: {
            some: {
                userId: userId
            }
        }
    };

    const skip = (pageNumber - 1) * limit;

    const auctions = await prisma.auction.findMany({
        where,
        orderBy: {
            updatedAt: "desc"
        },
        skip,
        take: limit,
        include: {
            seller: {
                select: {
                    id: true,
                    fullName: true,
                    username: true,
                    profilePicture: true
                }
            },
            bids: {
                where: {
                    userId: userId
                },
                orderBy: {
                    amount: "desc"
                },
                take: 1,
                select: {
                    amount: true,
                    createdAt: true
                }
            }
        }
    });

    const totalAuctions = await prisma.auction.count({ where });

    return res.status(200).json(
        new apiResponse(200, {
            auctions,
            pagination: {
                currentPage: pageNumber,
                hasNextPage: skip + auctions.length < totalAuctions,
                hasPreviousPage: pageNumber > 1
            }
        }, "Participated auctions fetched successfully")
    );
});

const getAuctionBids = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const viewerId = (req as any).user?.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    // optional limit: integer 1–6, default 3
    const rawLimit = req.query.limit;
    let bidLimit = 3;
    if (rawLimit !== undefined) {
        const parsed = Number(rawLimit);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 6) {
            throw new apiError(400, "limit must be an integer between 1 and 6");
        }
        bidLimit = parsed;
    }

    const auction = await prisma.auction.findUnique({
        where: { id },
        select: {
            id: true,
            status: true,
            sellerId: true
        }
    });

    if (!auction) {
        throw new apiError(404, "Auction not found");
    }

    // Cancelled auctions are visible only to their sellers
    if (
        auction.status === "CANCELLED" &&
        auction.sellerId !== viewerId
    ) {
        throw new apiError(404, "Auction not found");
    }

    const bids = await prisma.bid.findMany({
        where: {
            auctionId: id
        },
        orderBy: {
            createdAt: "desc"
        },
        take: bidLimit,
        include: {
            user: {
                select: {
                    id: true,
                    fullName: true,
                    username: true,
                    profilePicture: true
                }
            }
        }
    });

    return res.status(200).json(
        new apiResponse(200, bids, "Auction bid history fetched successfully")
    );
});

const placeBid = asyncHandler(async (req, res) => {

    const { id } = req.params;
    const { amount } = req.body;
    const userId = (req as any).user.id;

    if (typeof id !== "string") {
        throw new apiError(400, "Invalid auction ID");
    }

    if (
        amount === undefined ||
        amount === null ||
        amount === "" ||
        (typeof amount !== "number" && typeof amount !== "string")
    ) {
        throw new apiError(400, "Bid amount is required");
    }

    const bidAmount = Number(amount);

    if (
        !Number.isFinite(bidAmount) ||
        !Number.isInteger(bidAmount) ||
        bidAmount <= 0
    ) {
        throw new apiError(400, "Bid amount must be a valid whole number");
    }

    const result = await prisma.$transaction(async (tx) => {

        // Lock the auction row
        await tx.$queryRaw`
            SELECT "id" FROM "Auction"
            WHERE "id" = ${id}
            FOR UPDATE
        `;

        const auction = await tx.auction.findUnique({
            where: { id }
        });

        if (!auction) {
            throw new apiError(404, "Auction not found");
        }

        const now = new Date();

        if (auction.status !== "ACTIVE") {
            throw new apiError(400, "Auction is not active");
        }

        if (auction.startTime > now) {
            throw new apiError(400, "Auction has not started yet");
        }

        if (auction.endTime <= now) {
            throw new apiError(400, "Auction has already ended");
        }

        if (auction.sellerId === userId) {
            throw new apiError(400, "You cannot bid on your own auction");
        }

        // Check whether bids exist
        const bidCount = await tx.bid.count({
            where: { auctionId: id }
        });

        // Calculate minimum bid
        let minimumBid: number;

        if (bidCount === 0) {

            minimumBid = Number(auction.startingPrice);

        } else {

            const increment = Math.ceil(Number(auction.startingPrice) * 0.01);

            minimumBid = Number(auction.currentPrice) + increment;
        }

        if (bidAmount < minimumBid) {
            throw new apiError(400, `Minimum bid amount is ₹${minimumBid}`);
        }

        // Check user's wallet balance
        const wallet = await tx.wallet.findUnique({
            where: { userId }
        });

        if (!wallet || Number(wallet.balance) < bidAmount) {
            throw new apiError(400, "Insufficient wallet balance");
        }

        // Check auction end time again before placing bid
        if (auction.endTime <= new Date()) {
            throw new apiError(400, "Auction has already ended");
        }

        // Create bid
        const bid = await tx.bid.create({
            data: {
                amount: bidAmount,
                auctionId: id,
                userId
            }
        });

        // Update auction's current price
        const updatedAuction = await tx.auction.update({
            where: { id },
            data: {
                currentPrice: bidAmount
            }
        });

        return {
            bid,
            auction: updatedAuction
        };

    });

    io.to(`auction-${id}`).emit("newBid", result);
    io.to("auctions").emit("auctionPriceChanged", {
        auctionId: id,
        currentPrice: result.auction.currentPrice
    });

    return res.status(201).json(
        new apiResponse(201, result, "Bid placed successfully")
    );
});
 






// public listing of a seller's auctions — the seller themselves can
// see all statuses, everyone else only non-cancelled ones
const getSellerAuctions = asyncHandler(async (req, res) => {
    const { sellerId } = req.params;
    const viewerId = (req as any).user?.id;

    const { status, sortBy = "latest", page = "1" } = req.query;

    const limit = 12;
    const pageNumber = Number(page);

    if (typeof sellerId !== "string" || !sellerId?.trim()) {
        throw new apiError(400, "Invalid seller ID");
    }

    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
        throw new apiError(400, "Invalid page number");
    }

    const seller = await prisma.user.findUnique({
        where: { id: sellerId },
        select: {
            id: true,
            username: true,
            fullName: true,
            profilePicture: true
        }
    });

    if (!seller) {
        throw new apiError(404, "Seller not found");
    }

    const isSelf = viewerId === seller.id;

    // cancelled auctions are visible only to their seller
    const where: any = { sellerId };

    if (!isSelf) {
        where.status = { not: "CANCELLED" };
    }

    if (status) {
        if (isSelf) {
            where.status = status;
        } else if (status !== "CANCELLED") {
            where.status = status;
        } else {
            throw new apiError(403, "Cancelled auctions are visible only to the seller");
        }
    }

    let orderBy: any;

    if (sortBy === "latest") {
        orderBy = { createdAt: "desc" };
    } else if (sortBy === "oldest") {
        orderBy = { createdAt: "asc" };
    } else if (sortBy === "endingSoonest") {
        orderBy = { endTime: "asc" };
    } else if (sortBy === "priceLowToHigh") {
        orderBy = { currentPrice: "asc" };
    } else if (sortBy === "priceHighToLow") {
        orderBy = { currentPrice: "desc" };
    } else {
        throw new apiError(400, "Invalid sorting option");
    }

    const skip = (pageNumber - 1) * limit;

    const auctions = await prisma.auction.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
            seller: {
                select: {
                    id: true,
                    fullName: true,
                    username: true,
                    profilePicture: true
                }
            }
        }
    });

    const totalAuctions = await prisma.auction.count({ where });

    return res.status(200).json(
        new apiResponse(200, {
            seller,
            auctions,
            pagination: {
                currentPage: pageNumber,
                hasNextPage: skip + auctions.length < totalAuctions,
                hasPreviousPage: pageNumber > 1
            }
        }, "Seller auctions fetched successfully")
    );
});

export { createAuction, uploadAuctionImage, updateAuction, updateAuctionPrice, updateAuctionTiming, updateAuctionImages, deleteAuction, cancelAuction, getAuctionById, getAllAuctions, getMyAuctions, getMyWonAuctions, getMyParticipatedAuctions, getAuctionBids, placeBid, getSellerAuctions };
