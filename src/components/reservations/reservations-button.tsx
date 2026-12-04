import { connection } from "next/server";
import { Suspense } from "react";
import type { ReservationKind } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/auth";
import { canConfirm, canReserve } from "@/lib/reservations/compute";
import { listReservations, loadReservationOptions } from "@/lib/reservations/load";
import { ReservationsPanel } from "./reservations-panel";

/** ปุ่มเปิดแผงรายการจองของฝั่ง Fiber/Bandwidth (server component — โหลดข้อมูลสด) */
export async function ReservationsButton({ kind }: { kind: ReservationKind }) {
  await connection();
  const [rows, { customers }, user] = await Promise.all([listReservations(kind), loadReservationOptions(), getCurrentUser()]);
  return (
    <Suspense fallback={null}>
      <ReservationsPanel kind={kind} rows={rows} customers={customers} canEdit={canReserve(user.role)} mayConfirm={canConfirm(user.role)} viewerId={user.id} />
    </Suspense>
  );
}
