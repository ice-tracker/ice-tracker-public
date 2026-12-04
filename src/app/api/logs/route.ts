import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import prisma from "@/lib/prisma";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  // `snapshot` is deliberately not selected. It holds a full JSON copy of the
  // report as it stood before the action, which means the real Latitude and
  // Longitude and the street address - the three things the rest of the app
  // takes care never to serialize. Up to 1000 of them were being sent on every
  // load of the Logs tab, and nothing in the UI renders them. The column stays
  // in the database, which is the point of an audit record; it just does not
  // leave the server. A future per-entry endpoint can serve one if an admin
  // ever needs to inspect it.
  const logs = await prisma.auditLog.findMany({
    select: {
      id: true,
      action: true,
      resource: true,
      resourceId: true,
      actorId: true,
      actorEmail: true,
      batchId: true,
      source: true,
      reason: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });

  return NextResponse.json(logs);
}
