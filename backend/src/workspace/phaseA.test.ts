/**
 * phaseA.test.ts
 *
 * Integration tests for Phase A endpoints:
 *   P1  GET  /api/users/wallet/balance (auth)
 *   P2  GET  /api/users/wallet (auth, with transaction history)
 *   P3  POST /api/admin/wallet/credit — balance + transaction recorded atomically
 *   P4  POST /api/admin/wallet/debit — balance + transaction recorded atomically
 *   P5  Debit exceeding balance → 400, no transaction, balance unchanged
 *   P6  Invalid credit amount → 400, no transaction
 *   P7  GET  /api/users/dashboard/stats (auth)
 *   P8  GET  /api/users/seller/:username (public)
 *   P9  GET  /api/users/seller/:username — 404 for unknown
 *   P10 GET  /api/auctions/seller/:sellerId (public)
 *   P11 PATCH /api/users/profile — fullName update
 *   P12 PATCH /api/users/profile — username taken → 400
 *   P13 PATCH /api/users/profile — invalid username → 400
 *   P14 Wallet endpoints without auth → 401
 *   P15 Public seller profile does NOT expose email
 */

import http from "node:http";
import { randomUUID } from "node:crypto";

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:5000";
const PORT = new URL(BASE).port || "80";

const request = async (path: string, method: string, body?: unknown, cookie?: string) => {
    const bodyStr = body ? JSON.stringify(body) : undefined;

    return await new Promise<{ status: number; body: any; setCookie: string[] }>((resolve, reject) => {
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

const login = async (email: string) => {
    const r = await request("/api/auth/login", "POST", { email, password: "Password123" });
    if (r.status !== 200) throw new Error(`Login failed for ${email}: ${r.status}`);
    return r.setCookie.map((l: string) => l.split(";")[0].trim()).join("; ");
};

async function run() {
    console.log("\n════════════════════════════════════════════");
    console.log("  Phase A — Integration Test Suite");
    console.log(`  Target: ${BASE}`);
    console.log("════════════════════════════════════════════\n");

    let passed = 0;
    let failed = 0;
    const assert = (name: string, ok: boolean, detail = "") => {
        console.log(`  ${ok ? "✓" : "✗"}  ${name}${detail ? " — " + detail : ""}`);
        if (ok) passed++; else { failed++; console.error(`     FAIL: ${detail}`); }
    };

    // users: alice (regular), bob (admin)
    const cookieAlice = await login("wstest_alice@example.com");
    const cookieBob = await login("wstest_bob@example.com");

    // get alice's id for admin operations
    const aliceProfile = await request("/api/auth/checkauth", "GET", undefined, cookieAlice);
    const aliceId = aliceProfile.body?.data?.id;

    // ── P1: wallet balance ──────────────────────────────────────────────────
    {
        const r = await request("/api/users/wallet/balance", "GET", undefined, cookieAlice);
        assert(
            "P1 GET /api/users/wallet/balance returns balance",
            r.status === 200 && typeof r.body?.data?.balance !== "undefined",
            `status=${r.status} balance=${r.body?.data?.balance}`
        );
    }

    // ── P2: wallet with history (before any new transactions) ──────────────
    {
        const r = await request("/api/users/wallet", "GET", undefined, cookieAlice);
        assert(
            "P2 GET /api/users/wallet returns balance + transactions",
            r.status === 200 &&
            Array.isArray(r.body?.data?.transactions) &&
            typeof r.body?.data?.balance !== "undefined",
            `status=${r.status} txCount=${r.body?.data?.transactions?.length}`
        );
    }

    // ── P3: admin credit — atomic balance + transaction ────────────────────
    {
        const before = await request("/api/users/wallet", "GET", undefined, cookieAlice);
        const balanceBefore = Number(before.body?.data?.balance);
        const txCountBefore = before.body?.data?.transactions?.length ?? 0;

        const r = await request("/api/admin/wallet/credit", "POST", {
            userId: aliceId,
            amount: 500,
            description: "Phase A test credit"
        }, cookieBob);

        const after = await request("/api/users/wallet", "GET", undefined, cookieAlice);
        const balanceAfter = Number(after.body?.data?.balance);
        const txs = after.body?.data?.transactions ?? [];

        assert(
            "P3 Admin credit — 200 and balance increased by 500",
            r.status === 200 && balanceAfter === balanceBefore + 500,
            `status=${r.status} ${balanceBefore} → ${balanceAfter}`
        );

        const newTx = txs.find((t: any) =>
            Number(t.amount) === 500 && t.type === "CREDIT" && t.description === "Phase A test credit"
        );
        assert(
            "P3b Credit transaction recorded in history",
            Boolean(newTx),
            `txFound=${Boolean(newTx)} txCount=${txs.length} (was ${txCountBefore})`
        );
    }

    // ── P4: admin debit — atomic balance + transaction ─────────────────────
    {
        const before = await request("/api/users/wallet", "GET", undefined, cookieAlice);
        const balanceBefore = Number(before.body?.data?.balance);

        const r = await request("/api/admin/wallet/debit", "POST", {
            userId: aliceId,
            amount: 200,
            description: "Phase A test debit"
        }, cookieBob);

        const after = await request("/api/users/wallet", "GET", undefined, cookieAlice);
        const balanceAfter = Number(after.body?.data?.balance);
        const txs = after.body?.data?.transactions ?? [];

        assert(
            "P4 Admin debit — 200 and balance decreased by 200",
            r.status === 200 && balanceAfter === balanceBefore - 200,
            `status=${r.status} ${balanceBefore} → ${balanceAfter}`
        );

        const newTx = txs.find((t: any) =>
            Number(t.amount) === 200 && t.type === "DEBIT" && t.description === "Phase A test debit"
        );
        assert(
            "P4b Debit transaction recorded in history",
            Boolean(newTx),
            `txFound=${Boolean(newTx)}`
        );
    }

    // ── P5: debit exceeding balance → 400, no side effects ─────────────────
    {
        const before = await request("/api/users/wallet", "GET", undefined, cookieAlice);
        const balanceBefore = Number(before.body?.data?.balance);
        const txCountBefore = before.body?.data?.transactions?.length ?? 0;

        const r = await request("/api/admin/wallet/debit", "POST", {
            userId: aliceId,
            amount: balanceBefore + 100000
        }, cookieBob);

        const after = await request("/api/users/wallet", "GET", undefined, cookieAlice);

        assert(
            "P5 Debit exceeding balance → 400",
            r.status === 400,
            `status=${r.status}`
        );
        assert(
            "P5b Balance unchanged and no extra transaction",
            Number(after.body?.data?.balance) === balanceBefore &&
            (after.body?.data?.transactions?.length ?? 0) === txCountBefore,
            `balance=${balanceBefore}→${after.body?.data?.balance} tx=${txCountBefore}→${after.body?.data?.transactions?.length}`
        );
    }

    // ── P6: invalid credit amount → 400, no transaction ───────────────────
    {
        const before = await request("/api/users/wallet", "GET", undefined, cookieAlice);
        const txCountBefore = before.body?.data?.transactions?.length ?? 0;

        const r = await request("/api/admin/wallet/credit", "POST", {
            userId: aliceId,
            amount: -50
        }, cookieBob);

        const after = await request("/api/users/wallet", "GET", undefined, cookieAlice);

        assert(
            "P6 Invalid credit amount → 400, no transaction created",
            r.status === 400 && (after.body?.data?.transactions?.length ?? 0) === txCountBefore,
            `status=${r.status} tx=${after.body?.data?.transactions?.length}`
        );
    }

    // ── P7: dashboard stats ────────────────────────────────────────────────
    {
        const r = await request("/api/users/dashboard/stats", "GET", undefined, cookieAlice);
        const d = r.body?.data;

        const buyerOk =
            typeof d?.buyer?.bidsPlaced === "number" &&
            typeof d?.buyer?.auctionsParticipated === "number" &&
            typeof d?.buyer?.auctionsWon === "number" &&
            typeof d?.buyer?.estimatedWinningValue === "number";

        const sellerOk =
            typeof d?.seller?.totalListed === "number" &&
            typeof d?.seller?.activeAuctions === "number" &&
            typeof d?.seller?.upcomingAuctions === "number" &&
            typeof d?.seller?.endedAuctions === "number" &&
            typeof d?.seller?.soldAuctions === "number" &&
            typeof d?.seller?.totalBidsReceived === "number" &&
            typeof d?.seller?.estimatedSalesValue === "number";

        const paymentsOk =
            d?.payments?.completedEarnings === 0 &&
            d?.payments?.completedSpending === 0 &&
            typeof d?.payments?.note === "string";

        assert("P7 Dashboard stats — buyer metrics present", r.status === 200 && buyerOk, `status=${r.status}`);
        assert("P7b Dashboard stats — seller metrics present", sellerOk, "");
        assert("P7c Dashboard stats — payments clearly zero with note", paymentsOk, "");
        assert(
            "P7d Dashboard stats — recentActivity is an array",
            Array.isArray(d?.recentActivity),
            `count=${d?.recentActivity?.length}`
        );
    }

    // ── P8/P9/P15: public seller profile ───────────────────────────────────
    {
        const r = await request("/api/users/seller/wstest_alice", "GET");
        const d = r.body?.data;

        assert(
            "P8 Public seller profile (no auth) — 200",
            r.status === 200 && d?.username === "wstest_alice",
            `status=${r.status}`
        );
        assert(
            "P15 Seller profile does NOT expose email or private fields",
            d?.email === undefined &&
            d?.password === undefined &&
            d?.isAdmin === undefined &&
            d?.refreshToken === undefined &&
            d?.wallet === undefined,
            `keys=${Object.keys(d ?? {}).join(",")}`
        );
        assert(
            "P8b Seller profile includes stats",
            typeof d?.stats?.totalAuctions === "number",
            `stats=${JSON.stringify(d?.stats)}`
        );

        const r404 = await request("/api/users/seller/does_not_exist_xyz", "GET");
        assert("P9 Unknown seller → 404", r404.status === 404, `status=${r404.status}`);
    }

    // ── P10: public seller auctions ───────────────────────────────────────
    {
        const profile = await request("/api/users/seller/wstest_alice", "GET");
        const sellerId = profile.body?.data?.id;

        const r = await request(`/api/auctions/seller/${sellerId}`, "GET");
        const d = r.body?.data;

        assert(
            "P10 Seller auction listings — 200 with seller + auctions + pagination",
            r.status === 200 &&
            d?.seller?.username === "wstest_alice" &&
            Array.isArray(d?.auctions) &&
            typeof d?.pagination?.hasNextPage === "boolean",
            `status=${r.status} count=${d?.auctions?.length}`
        );

        const r404 = await request("/api/auctions/seller/nonexistent-seller-id", "GET");
        assert("P10b Unknown seller → 404", r404.status === 404, `status=${r404.status}`);
    }

    // ── P11–P13: profile update ────────────────────────────────────────────
    {
        const r = await request("/api/users/profile", "PATCH", {
            fullName: "WS Test Alice Updated"
        }, cookieAlice);

        assert(
            "P11 PATCH profile fullName — 200 and updated",
            r.status === 200 && r.body?.data?.fullName === "WS Test Alice Updated",
            `status=${r.status} name=${r.body?.data?.fullName}`
        );

        // restore original name
        await request("/api/users/profile", "PATCH", { fullName: "WS Test alice" }, cookieAlice);

        const taken = await request("/api/users/profile", "PATCH", {
            username: "wstest_bob"
        }, cookieAlice);
        assert("P12 Taken username → 400", taken.status === 400, `status=${taken.status}`);

        const invalid = await request("/api/users/profile", "PATCH", {
            username: "bad name!"
        }, cookieAlice);
        assert("P13 Invalid username format → 400", invalid.status === 400, `status=${invalid.status}`);

        const noFields = await request("/api/users/profile", "PATCH", {}, cookieAlice);
        assert("P13b No fields provided → 400", noFields.status === 400, `status=${noFields.status}`);
    }

    // ── P14: wallet endpoints without auth ────────────────────────────────
    {
        const r1 = await request("/api/users/wallet/balance", "GET");
        const r2 = await request("/api/users/wallet", "GET");
        const r3 = await request("/api/users/dashboard/stats", "GET");
        const r4 = await request("/api/users/profile", "PATCH", { fullName: "X" });

        assert(
            "P14 Wallet/dashboard/profile without auth → 401",
            r1.status === 401 && r2.status === 401 && r3.status === 401 && r4.status === 401,
            `${r1.status}, ${r2.status}, ${r3.status}, ${r4.status}`
        );
    }

    console.log("\n════════════════════════════════════════════");
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log("════════════════════════════════════════════\n");
    process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => { console.error("Test crashed:", err); process.exit(1); });
