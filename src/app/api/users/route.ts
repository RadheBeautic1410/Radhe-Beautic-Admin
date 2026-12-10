import { getAllUsersWithRole, UserQuery } from "@/src/data/user";
import { accessCan, checkPermission } from "@/src/lib/permissions/server";
import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";

export async function GET() {
    const guard = await checkPermission(["staff.view"]);
    const query: UserQuery = {
        role: [UserRole.SELLER, UserRole.UPLOADER, UserRole.ADMIN, UserRole.RESELLER, UserRole.USER, UserRole.SHOP_SELLER, UserRole.SELLER_MANAGER],
    };
    if (guard.ok) {
        const users = await getAllUsersWithRole(query);
        // staff.view alone must not receive passwords, even if the page hides them
        const data = accessCan(guard.access, "staff.resetPassword")
            ? users
            : users?.map((user) => ({ ...user, password: null }));
        return new NextResponse(JSON.stringify({ data }), { status: 200 })
    }
    return new NextResponse(null, {
        status: guard.status
    });
}
