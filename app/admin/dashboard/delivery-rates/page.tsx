import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isActiveAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { normalize, parseRate, validLocation } from "@/lib/delivery-rates";
import { Prisma } from "@/app/generated/prisma/client";

const path = "/admin/dashboard/delivery-rates";
export const metadata = { title: "Delivery rates" };
export const dynamic = "force-dynamic";

async function save(data: FormData) {
  "use server";
  if (!(await isActiveAdmin())) redirect("/admin/login");
  const field = (key: string) => {
    const value = data.get(key);
    return typeof value === "string" ? value.trim() : "";
  };
  if (!/^\d{1,10}$/.test(field("revision")) || Number(field("revision")) > 2147483647) redirect(path + "?result=conflict");
  const revision = Number(field("revision"));
  const id = field("id");
  const nationwide = data.has("nationwide");
  const settingsOnly = field("action") === "coverage";
  const city = normalize(field("city"));
  const province = normalize(field("province"));
  const area = normalize(field("area"));
  const feePaisa = parseRate(field("fee"));
  if (!settingsOnly && (feePaisa === null || [city, province, area].some(value => !validLocation(value))
    || (city === "karachi" && province !== "sindh"))) redirect(path + "?result=invalid");

  try {
    const saved = await prisma.$transaction(async tx => {
      const updated = await tx.deliverySettings.updateMany({
        where: { id: 1, revision },
        data: { revision: { increment: 1 }, ...(settingsOnly ? { nationwide } : {}) },
      });
      if (!updated.count) return false;
      if (!settingsOnly && feePaisa !== null) {
        const zone = { province, city, area, feePaisa, enabled: data.has("enabled") };
        if (id) await tx.deliveryZone.update({ where: { id }, data: zone });
        else await tx.deliveryZone.create({ data: zone });
      }
      return true;
    });
    if (!saved) redirect(path + "?result=conflict");
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      redirect(path + "?result=duplicate");
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") redirect(path + "?result=conflict");
    throw error;
  }
  revalidatePath(path);
  redirect(path + "?result=saved");
}

const messages = new Map([
  ["invalid", "Enter a valid area, city, province and PKR fee from 0 to 9,999,999.99 (up to two decimal places). Karachi must be in Sindh."],
  ["duplicate", "This area already exists. Edit its rate below."],
  ["conflict", "Rates changed during editing. Review the latest values and try again."],
  ["saved", "Changes saved."],
]);

export default async function Rates({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  if (!(await isActiveAdmin())) redirect("/admin/login");
  const [settings, zones] = await prisma.$transaction([
    prisma.deliverySettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.deliveryZone.findMany({ orderBy: [{ city: "asc" }, { area: "asc" }] }),
  ], { isolationLevel: "RepeatableRead" });
  const message = messages.get((await searchParams).result ?? "");
  const button = "rounded-lg bg-emerald-900 px-4 py-2 text-white";
  const input = "block w-full rounded-lg border p-2 capitalize";
  return <main className="mx-auto max-w-6xl space-y-5 p-5 text-slate-800">
    <h1 className="text-3xl font-semibold">Delivery rates</h1>
    {message && <p role="status" className="rounded-lg border bg-white p-3">{message}</p>}
    <aside className="space-y-2 rounded-xl bg-emerald-50 p-5">
      <h2 className="font-semibold">How rates work</h2>
      <p>One fee applies per order for the selected area. Zero means free. Only enabled areas appear at checkout.
      Karachi uses local riders. Other cities require nationwide delivery to be on.</p>
      <p>Check your rider quote, confirm the area and PKR amount, then save one row at a time.
      Verify it in the cart. Changes apply immediately to new orders. Existing orders keep their original fee.</p>
      <p>Record the actual rider or courier cost on the order. Any excess over the customer fee is your expense.</p>
    </aside>
    <form key={settings.revision} action={save} className="rounded-xl border bg-white p-4 flex flex-wrap items-center gap-4">
      <input type="hidden" name="revision" value={settings.revision}/>
      <label><input type="checkbox" name="nationwide" defaultChecked={settings.nationwide}/> Enable nationwide delivery</label>
      <button name="action" value="coverage" className={button}>Save coverage</button>
    </form>
    {!zones.length && <p role="status">No delivery zones yet. Add and enable a zone to accept orders in its area.</p>}
    {[null, ...zones].map(zone => <form key={(zone?.id ?? "new") + settings.revision} action={save}
      className="grid items-end gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <h2 className="col-span-full font-semibold capitalize">{zone ? zone.area + " · " + zone.city : "Add a zone"}</h2>
      <input type="hidden" name="revision" value={settings.revision}/>
      <input type="hidden" name="id" value={zone?.id ?? ""}/>
      <label>Province / region<input className={input} name="province" required maxLength={100} defaultValue={zone?.province ?? "Sindh"}/></label>
      <label>City<input className={input} name="city" required maxLength={100} defaultValue={zone?.city ?? "Karachi"}/></label>
      <label>Area<input className={input} name="area" required maxLength={100} defaultValue={zone?.area}/></label>
      <label>Fee (PKR)<input className={input} name="fee" type="number" required min="0" max="9999999.99" step="0.01" defaultValue={zone ? zone.feePaisa / 100 : ""}/></label>
      <label><input type="checkbox" name="enabled" defaultChecked={zone?.enabled}/> Enabled</label>
      <button className={button}>{zone ? "Save zone" : "Add zone"}</button>
    </form>)}
  </main>;
}
