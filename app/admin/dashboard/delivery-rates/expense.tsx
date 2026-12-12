import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { parseRate } from "@/lib/delivery-rates";
import { prisma } from "@/lib/prisma";

export function DeliveryExpense({ id, cost, fee }: { id: string; cost: string | null; fee: number }) {
  async function record(data: FormData) {
    "use server";
    if (!(await isActiveAdmin())) redirect("/admin/login");
    const amount = parseRate(String(data.get("cost") ?? ""));
    if (amount === null) throw new Error("Invalid courier cost");
    const result = await prisma.order.updateMany({
      where: { id, actualDeliveryCost: cost },
      data: { actualDeliveryCost: (amount / 100).toFixed(2) },
    });
    const path = "/admin/dashboard/orders/" + id;
    revalidatePath(path);
    if (!result.count) redirect(path + "?costConflict=1");
  }
  return <form action={record} className="my-3 space-y-2 print:hidden">
    <label>Actual rider / courier cost (PKR)
      <input name="cost" type="number" min="0" max="9999999.99" required step="0.01"
        className="block rounded border p-2" defaultValue={cost ?? ""}/>
    </label>
    <button className="rounded bg-emerald-900 px-3 py-2 text-white">Save cost</button>
    {cost !== null && <p>Customer fee less cost · Rs. {(fee - Number(cost)).toFixed(2)}</p>}
  </form>;
}
