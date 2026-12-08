/**
 * socket.room.test.ts
 *
 * Verifies workspace room isolation between two authenticated users.
 * A's sync reaches only A's socket, B's sync reaches only B's socket.
 */
import http from "node:http";
import { randomUUID } from "node:crypto";
import { io as ioClient } from "socket.io-client";
import type { Socket } from "socket.io-client";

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

const registerUser = async (suffix: string): Promise<string> => {
    const r = await httpRequest("/api/auth/signup", "POST", {
        username: `wstest_${suffix}`,
        fullname: `Iso ${suffix}`,
        email: `wstest_${suffix}@example.com`,
        password: "Password123",
    });

    if (r.status !== 201) {
        throw new Error(`Could not register user ${suffix}: ${r.status}`);
    }

    return r.setCookie.map((l) => l.split(";")[0].trim()).join("; ");
};

const connectSocket = (cookie: string): Socket => {
    return ioClient(BASE, {
        transports: ["websocket"],
        reconnection: false,
        extraHeaders: { Cookie: cookie },
    });
};

// resolves once the socket is connected
const whenConnected = async (socket: Socket): Promise<boolean> => {
    return await new Promise((resolve) => {
        if (socket.connected) return resolve(true);
        socket.once("connect", () => resolve(true));
        socket.once("connect_error", () => resolve(false));
    });
};

async function run() {
    console.log("\n════════════════════════════════════════════");
    console.log("  Socket.IO Workspace Room Isolation Test");
    console.log(`  Target: ${BASE}`);
    console.log("════════════════════════════════════════════\n");

    let passed = 0;
    let failed = 0;

    const assert = (name: string, ok: boolean, detail = "") => {
        console.log(`  ${ok ? "✓" : "✗"}  ${name}${detail ? " — " + detail : ""}`);
        if (ok) passed++; else { failed++; console.error(`     FAIL: ${detail}`); }
    };

    const runTag = Date.now();
    const cookieA = await registerUser(`isoA${runTag}`);
    const cookieB = await registerUser(`isoB${runTag}`);

    const socketA = connectSocket(cookieA);
    const socketB = connectSocket(cookieB);

    const aConnected = await whenConnected(socketA);
    const bConnected = await whenConnected(socketB);

    socketA.emit("joinWorkspace");
    socketB.emit("joinWorkspace");

    // let the server process the room joins
    await wait(300);

    assert("T-ISO-1 Both authenticated sockets connected", aConnected && bConnected, `A=${aConnected} B=${bConnected}`);

    // track workspaceUpdated on both sockets
    let aReceived: any = null;
    let bReceived: any = null;
    let bEventCount = 0;

    socketA.on("workspaceUpdated", (payload: any) => { aReceived = payload; });
    socketB.on("workspaceUpdated", (payload: any) => { bReceived = payload; bEventCount++; });

    // user A syncs an accepted operation → broadcast goes to workspace-{A} only
    const syncResp = await httpRequest("/api/workspace/sync", "POST", {
        operations: [{
            operationId: randomUUID(),
            deviceId: "device-iso-A",
            type: "UPDATE_NAVIGATION",
            payload: { navigation: { path: "/iso-test" } },
            baseVersion: 0,
        }],
    }, cookieA);

    assert("T-ISO-2 User A sync succeeded (200, accepted)", syncResp.status === 200 && syncResp.body?.data?.results?.[0]?.status === "accepted", `status=${syncResp.status}`);

    await wait(2000);

    assert(
        "T-ISO-3 Socket A received workspaceUpdated broadcast",
        aReceived !== null && aReceived?.sourceDeviceId === "device-iso-A",
        `received=${aReceived !== null} source=${aReceived?.sourceDeviceId}`
    );
    assert(
        "T-ISO-4 Socket B did NOT receive user A's workspaceUpdated (room isolation)",
        bReceived === null && bEventCount === 0,
        `bEventCount=${bEventCount}`
    );

    // user B syncs their own op — B receives it, A does not get a new event
    const syncB = await httpRequest("/api/workspace/sync", "POST", {
        operations: [{
            operationId: randomUUID(),
            deviceId: "device-iso-B",
            type: "UPDATE_FILTERS",
            payload: { auctionListFilters: { status: "ACTIVE" } },
            baseVersion: 0,
        }],
    }, cookieB);

    assert("T-ISO-5 User B sync succeeded (200, accepted)", syncB.status === 200 && syncB.body?.data?.results?.[0]?.status === "accepted", `status=${syncB.status}`);

    // count events arriving on A only from now on
    let aEventsAfterB = 0;
    socketA.on("workspaceUpdated", () => { aEventsAfterB++; });

    await wait(2000);

    assert(
        "T-ISO-6 Socket B received its own workspaceUpdated (from device-iso-B)",
        bReceived !== null && bReceived?.sourceDeviceId === "device-iso-B",
        `source=${bReceived?.sourceDeviceId}`
    );
    assert(
        "T-ISO-7 Socket A did not receive user B's workspaceUpdated",
        aEventsAfterB === 0,
        `aEventsAfterB=${aEventsAfterB}`
    );

    socketA.disconnect();
    socketB.disconnect();

    console.log("\n════════════════════════════════════════════");
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log("════════════════════════════════════════════\n");
    process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => { console.error("Test crashed:", err); process.exit(1); });
