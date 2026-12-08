// one-off dev helper: promote wstest_bob to admin for Phase A testing
import "dotenv/config";
import prisma from "../db/db.js";

const main = async () => {
    const user = await prisma.user.findUnique({
        where: { email: "wstest_bob@example.com" },
        select: { id: true, username: true, isAdmin: true }
    });

    if (!user) {
        console.log("wstest_bob not found");
        process.exit(1);
    }

    if (user.isAdmin) {
        console.log(`${user.username} is already admin`);
        process.exit(0);
    }

    await prisma.user.update({
        where: { id: user.id },
        data: { isAdmin: true }
    });

    console.log(`${user.username} promoted to admin (id: ${user.id})`);
    process.exit(0);
};

main();
