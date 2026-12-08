/**
 * socket.auth.test.ts
 *
 * Targeted test for Socket.IO JWT authentication.
 * Uses the socket.io-client package to perform a real socket handshake.
 */
import http from "node:http";
import { io as ioClient } from "socket.io-client";
import type { Socket } from "socket.io-client";

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:5000";
const PORT = new URL(BASE).port || "80";

const wait = async (ms: number) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
};

// resolves on the first of connect / connect_error / timeout
const connectOutcome = async (socket: Socket, timeoutMs = 3000): Promise<{ connected: boolean; error: string }> => {
    return await new Promise((resolve) => {
        const timer = setTimeout(() => {
            resolve({ connected: false, error: "timeout" });
        }, timeoutMs);

        socket.on("connect", () => {
            clearTimeout(timer);
            resolve({ connected: true, error: "" });
        });

        socket.on("connect_error", (err: Error) => {
            clearTimeout(timer);
            resolve({ connected: false, error: err.message });
        });
    });
};

const loginForCookie = async (): Promise<string> => {
    const body = JSON.stringify({ email: "wstest_alice@example.com", password: "Password123" });

    const setCookie = await new Promise<string[]>((resolve, reject) => {
        const req = http.request({
            hostname: "localhost",
            port: PORT,
            path: "/api/auth/login",
            method: "POST",
            headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) },
        }, (res) => {
            let d = "";
            res.on("data", (c) => (d += c));
            res.on("end", () => resolve((res.headers["set-cookie"] as string[]) ?? []));
        });
        req.on("error", reject);
        req.write(body);
        req.end();
    });

    return setCookie.map((l) => l.split(";")[0].trim()).join("; ");
};

async function run() {
    console.log("\n════════════════════════════════════════════");
    console.log("  Socket.IO Authentication Tests");
    console.log(`  Target: ${BASE}`);
    console.log("════════════════════════════════════════════\n");

    let passed = 0;
    let failed = 0;

    const assert = (name: string, condition: boolean, detail = "") => {
        const icon = condition ? "✓" : "✗";
        console.log(`  ${icon}  ${name}${detail ? " — " + detail : ""}`);
        if (condition) passed++; else { failed++; console.error(`     FAIL: ${detail}`); }
    };

    // no cookie → connection error
    {
        const socket = ioClient(BASE, { transports: ["websocket"], reconnection: false });
        const outcome = await connectOutcome(socket);
        socket.disconnect();

        assert(
            "T19a Socket without cookie — handshake rejected",
            !outcome.connected && outcome.error.includes("Authentication required"),
            `error="${outcome.error}"`
        );
    }

    // invalid token cookie → connection error
    {
        const socket = ioClient(BASE, {
            transports: ["websocket"],
            reconnection: false,
            extraHeaders: { Cookie: "accessToken=invalid.jwt.token" },
        });
        const outcome = await connectOutcome(socket);
        socket.disconnect();

        assert(
            "T19b Invalid token — handshake rejected",
            !outcome.connected && outcome.error.includes("Authentication required"),
            `error="${outcome.error}"`
        );
    }

    // valid cookie → connects, joinWorkspace works without a userId argument
    {
        const cookie = await loginForCookie();

        const socket = ioClient(BASE, {
            transports: ["websocket"],
            reconnection: false,
            extraHeaders: { Cookie: cookie },
        });

        const outcome = await connectOutcome(socket);

        if (outcome.connected) {
            // no userId argument, the server derives the room from the verified cookie
            socket.emit("joinWorkspace");
            await wait(300);
        }

        socket.disconnect();

        assert(
            "T19c Valid cookie — socket connects and joinWorkspace emitted without userId",
            outcome.connected,
            `connected=${outcome.connected}`
        );
    }

    console.log("\n════════════════════════════════════════════");
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log("════════════════════════════════════════════\n");
    process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => { console.error(err); process.exit(1); });
