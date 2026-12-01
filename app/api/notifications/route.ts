import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { visibleProjectWhere } from "@/lib/project-auth";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || !(session.user as any).id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const scope = await visibleProjectWhere(userId);
    const access = Object.keys(scope).length ? {
      OR: [
        { link: null },
        { link: { not: { startsWith: "/projects/" } } },
        ...(await prisma.project.findMany({ where: scope, select: { code: true } })).flatMap(({ code }) => [
          { link: `/projects/${code}` },
          { link: { startsWith: `/projects/${code}/` } },
        ]),
      ],
    } : {};
    const where = { recipientId: userId, ...access };

    // Fetch the latest 50 notifications
    const notifications = await prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        actor: {
          select: { name: true, email: true },
        },
      },
    });

    const unreadCount = await prisma.notification.count({
      where: { ...where, isRead: false },
    });

    return NextResponse.json({ notifications, unreadCount });
  } catch (error) {
    console.error("Error fetching notifications:", error);
    return NextResponse.json(
      { error: "Failed to fetch notifications" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || !(session.user as any).id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = (session.user as any).id;

    let id: string | undefined;
    try {
      const body = await req.json();
      id = body?.id;
    } catch {
      // no body — mark all
    }

    // Mark a single notification as read, or all unread if no id provided.
    await prisma.notification.updateMany({
      where: id
        ? { id, recipientId: userId }
        : { recipientId: userId, isRead: false },
      data: { isRead: true },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error marking all notifications as read:", error);
    return NextResponse.json(
      { error: "Failed to update notifications" },
      { status: 500 }
    );
  }
}
