/**
 * socket.auction.regression.test.ts
 *
 * Verifies the EXISTING auction socket rooms and events still work
 * after the StateSync socket authentication additions.
 */
import http from "node:http";
import { io as ioClient } from "socket.io-client";

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:5000";
const PORT = new URL(BASE).port || "80";

const wait = async (ms: number) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
};

const httpRequest = async (
    path: string,
    method: string,
    body?: unknown,
    cookie?: string
): Promise<{ status: number; body: any; setCookie: string[] }> => {
    const bodyStr = body ? JSON.stringify(body) : undefined;

    return await new Promise((resolve, reject) => {
        const req = http.request({
            hostname: "localhost",
            port: PORT,
            path,
            method,
            headers: {
                "Content-Type": "application/json",
                ...(cookie ? { Cookie: cookie } : {}),
                ...(bodyStr ? { "Content-Length": Buffer.byteLength(bodyStr).toString() } : {}),
            },
        }, (res) => {
            let d = "";
            res.on("data", (c) => (d += c));
            res.on("end", () => {
                let parsed: any;
                try { parsed = JSON.parse(d); } catch { parsed = d; }
                resolve({
                    status: res.statusCode ?? 0,
                    body: parsed,
                    setCookie: (res.headers["set-cookie"] as string[]) ?? [],
                });
            });
        });
        req.on("error", reject);
        if (bodyStr) req.write(bodyStr);
        req.end();
    });
};

async function run() {
    console.log("\n════════════════════════════════════════════");
    console.log("  Auction Socket/HTTP Regression (post-StateSync)");
    console.log(`  Target: ${BASE}`);
    console.log("════════════════════════════════════════════\n");

    let passed = 0;
    let failed = 0;

    const assert = (name: string, ok: boolean, detail = "") => {
        console.log(`  ${ok ? "✓" : "✗"}  ${name}${detail ? " — " + detail : ""}`);
        if (ok) passed++; else { failed++; console.error(`     FAIL: ${detail}`); }
    };

    // public listing API still responds
    const list = await httpRequest("/api/auctions?status=ACTIVE", "GET");
    assert("R3 Public GET /api/auctions responds", list.status === 200, `status=${list.status}`);

    // login for a socket cookie
    const login = await httpRequest("/api/auth/login", "POST", {
        email: "wstest_alice@example.com",
        password: "Password123",
    });
    const cookie = login.setCookie.map((l: string) => l.split(";")[0].trim()).join("; ");
    assert("R0 Test user login for socket", login.status === 200, `status=${login.status}`);

    // auction socket events — joinListing then joinAuction on a missing auction
    {
        const socket = ioClient(BASE, {
            transports: ["websocket"],
            reconnection: false,
            extraHeaders: { Cookie: cookie },
        });

        let connected = false;
        let gotError = false;
        let auctionError: string | null = null;

        socket.on("connect", () => { connected = true; });
        socket.on("connect_error", () => { gotError = true; });
        socket.on("auctionError", (msg: string) => { auctionError = msg; });

        // wait for the connection
        await wait(1000);

        if (connected) {
            socket.emit("joinListing");
            await wait(400);

            // existing handler must still emit auctionError for a bad id
            socket.emit("joinAuction", "nonexistent-auction-id");
            await wait(1000);
        }

        socket.disconnect();

        assert("R1 joinListing works (connected, no connection error)", connected && !gotError, `connected=${connected} gotError=${gotError}`);
        assert("R2 joinAuction on missing auction emits auctionError", auctionError === "Auction not found", `error="${auctionError}"`);
    }

    console.log("\n════════════════════════════════════════════");
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log("════════════════════════════════════════════\n");
    process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => { console.error(err); process.exit(1); });
