import "./src/config/env.js";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { createServer } from "node:http";
import { connectDB } from "./src/db/db.js";
import authRoutes from "./src/routes/auth.routes.js";
import auctionRoutes from "./src/routes/auction.routes.js";
import userRoutes from "./src/routes/user.routes.js";
import adminRoutes from "./src/routes/admin.routes.js";
import workspaceRoutes from "./src/routes/workspace.routes.js";
import startAuctionScheduler from "./src/jobs/auction.scheduler.js";
import initSocket from "./src/socket/socket.js";

const app = express();
const server = createServer(app);

app.use(express.json());
app.use(cookieParser());
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));

app.use("/api/auth", authRoutes);
app.use("/api/auctions", auctionRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/workspace", workspaceRoutes);

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    await connectDB();

    initSocket(server);

    server.listen(PORT, () => {
        console.log(`Server running at http://localhost:${PORT}`);
        startAuctionScheduler();
    });
};

startServer();
