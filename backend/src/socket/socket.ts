import { Server } from "socket.io";
import type { Server as HTTPServer } from "node:http";
import type { Socket } from "socket.io";
import jwt from "jsonwebtoken";
import { parse as parseCookies } from "cookie";
import prisma from "../db/db.js";

export let io: Server;

// ─── Types ────────────────────────────────────────────────────────────────────

interface DecodedToken {
    id: string;
}

// Extend socket.data to hold our authenticated user and room tracking
declare module "socket.io" {
    interface SocketData {
        user: { id: string; username: string };
        currentRoom: string | null;
    }
}

// ─── Existing auction room helpers (unchanged) ────────────────────────────────

const leaveCurrentRoom = (socket: Socket) => {
    const currentRoom = socket.data.currentRoom;
    if (currentRoom) {
        socket.leave(currentRoom);
        socket.data.currentRoom = null;
    }
};

const joinListingRoom = (socket: Socket) => {
    leaveCurrentRoom(socket);
    socket.join("auctions");
    socket.data.currentRoom = "auctions";
    console.log(`${socket.id} joined auctions`);
};

const joinAuctionRoom = async (socket: Socket, auctionId: string) => {
    try {
        if (typeof auctionId !== "string" || !auctionId.trim()) {
            socket.emit("auctionError", "Invalid auction ID");
            return;
        }

        const auction = await prisma.auction.findUnique({
            where: { id: auctionId },
        });

        if (!auction) {
            socket.emit("auctionError", "Auction not found");
            return;
        }

        leaveCurrentRoom(socket);
        socket.join(`auction-${auctionId}`);
        socket.data.currentRoom = `auction-${auctionId}`;
        console.log(`${socket.id} joined auction-${auctionId}`);
    } catch (error) {
        console.error("Error joining auction room:", error);
        socket.emit("auctionError", "Unable to join auction");
    }
};

const leaveAuctionRoom = (socket: Socket, auctionId: string) => {
    const room = `auction-${auctionId}`;
    if (socket.data.currentRoom === room) {
        socket.leave(room);
        socket.data.currentRoom = null;
        joinListingRoom(socket);
    }
};

const leaveListingRoom = (socket: Socket) => {
    if (socket.data.currentRoom === "auctions") {
        leaveCurrentRoom(socket);
    }
};

// ─── Workspace room helpers (new) ─────────────────────────────────────────────

/**
 * Joins the authenticated user's private workspace room.
 *
 * Security guarantee: the room name is derived exclusively from
 * socket.data.user.id — which was set by the JWT handshake middleware and
 * is never supplied by the client.  A connected socket can only ever join
 * its own workspace room.
 */
const joinWorkspaceRoom = (socket: Socket) => {
    const userId = socket.data.user?.id;
    if (!userId) {
        // Should be unreachable — unauthenticated sockets are rejected at
        // handshake time — but guard defensively.
        socket.emit("workspaceError", "Not authenticated");
        return;
    }

    const room = `workspace-${userId}`;
    socket.join(room);
    console.log(`${socket.id} joined ${room}`);
};

const leaveWorkspaceRoom = (socket: Socket) => {
    const userId = socket.data.user?.id;
    if (!userId) return;

    const room = `workspace-${userId}`;
    socket.leave(room);
    console.log(`${socket.id} left ${room}`);
};

// ─── Socket.IO initialisation ─────────────────────────────────────────────────

const initSocket = (server: HTTPServer) => {
    io = new Server(server, {
        cors: {
            origin: process.env.CLIENT_URL,
            credentials: true,
        },
    });

    // ── Handshake authentication middleware ───────────────────────────────────
    //
    // Every connection must carry a valid accessToken HTTP-only cookie.
    // If the token is missing, expired, or invalid the connection is refused
    // with a 401 error before any event handler runs.
    //
    // We read the raw Cookie header from the socket handshake (not from a
    // client-emitted event) so the client cannot spoof the userId.
    //
    // If the access token is expired the client should refresh via
    // POST /api/auth/refreshtoken and then reconnect.
    io.use(async (socket, next) => {
        try {
            const rawCookie = socket.handshake.headers.cookie ?? "";
            const cookies = parseCookies(rawCookie);
            const token = cookies["accessToken"];

            if (!token) {
                return next(new Error("Authentication required: no access token"));
            }

            let decoded: DecodedToken;
            try {
                decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET!) as DecodedToken;
            } catch {
                return next(new Error("Authentication required: invalid or expired token"));
            }

            // Verify the user still exists (token could reference a deleted user)
            const user = await prisma.user.findUnique({
                where: { id: decoded.id },
                select: { id: true, username: true },
            });

            if (!user) {
                return next(new Error("Authentication required: user not found"));
            }

            // Attach to socket.data — available to all event handlers
            socket.data.user = user;
            socket.data.currentRoom = null;

            next();
        } catch (err) {
            console.error("Socket auth error:", err);
            next(new Error("Authentication error"));
        }
    });

    // ── Connection handler ────────────────────────────────────────────────────
    io.on("connection", (socket) => {
        const userId = socket.data.user.id;
        console.log(`User connected: ${socket.id} (userId: ${userId})`);

        // ── Existing auction room events (unchanged) ──────────────────────────
        socket.on("joinListing", () => {
            joinListingRoom(socket);
        });

        socket.on("leaveListing", () => {
            leaveListingRoom(socket);
        });

        socket.on("joinAuction", (auctionId: string) => {
            joinAuctionRoom(socket, auctionId);
        });

        socket.on("leaveAuction", (auctionId: string) => {
            leaveAuctionRoom(socket, auctionId);
        });

        // ── Workspace room events (new) ───────────────────────────────────────
        //
        // The client calls joinWorkspace to subscribe to workspace updates.
        // No userId argument is accepted — the room is derived from the
        // server-verified identity attached during the handshake middleware.

        socket.on("joinWorkspace", () => {
            joinWorkspaceRoom(socket);
        });

        socket.on("leaveWorkspace", () => {
            leaveWorkspaceRoom(socket);
        });

        // ── Disconnect ────────────────────────────────────────────────────────
        socket.on("disconnect", () => {
            console.log(`User disconnected: ${socket.id} (userId: ${userId})`);
        });
    });
};

export default initSocket;
