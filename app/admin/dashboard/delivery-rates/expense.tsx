import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { Prisma } from "@/app/generated/prisma/client";
import { formatPrice } from "@/lib/format-price";
import { settlementScope } from "@/lib/cod-settlement";
import { parseRate } from "@/lib/delivery-rates";
import { prisma } from "@/lib/prisma";

export function DeliveryExpense({ id, cost, fee }: { id: string; cost: string | null; fee: string }) {
  async function record(data: FormData) {
    "use server";
    if (!(await isActiveAdmin())) redirect("/admin/login");
    const amount = parseRate(String(data.get("cost") ?? ""));
    const path = "/admin/dashboard/orders/" + id;
    if (amount === null) redirect(path + "?costResult=invalid");
    const result = await prisma.order.updateMany({
      where: { id, actualDeliveryCost: cost, NOT: settlementScope },
      data: { actualDeliveryCost: (amount / 100).toFixed(2) },
    });
    revalidatePath(path);
    redirect(path + (result.count ? "?costResult=saved" : "?costResult=conflict"));
  }
  return <form action={record} className="my-3 space-y-2 print:hidden">
    <label>Actual rider / courier cost (PKR)
      <input name="cost" type="number" min="0" max="9999999.99" required step="0.01"
        className="block rounded border p-2" defaultValue={cost ?? ""}/>
    </label>
    <button className="rounded bg-emerald-900 px-3 py-2 text-white">Save cost</button>
    {cost !== null && <p>Delivery {new Prisma.Decimal(fee).lt(cost) ? "loss" : "margin"} · {formatPrice(new Prisma.Decimal(fee).minus(cost).abs().toNumber(), 2)}</p>}
  </form>;
}
