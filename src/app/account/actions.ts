"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/cf";
import { licenseActivations, licenses } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { createCustomerPortalLink } from "@/lib/creem";

export async function removeActivation(form: FormData) {
  const user = await requireUser();
  const activationId = String(form.get("activationId"));
  const db = getDb();
  const row = await db
    .select({ id: licenseActivations.id })
    .from(licenseActivations)
    .innerJoin(licenses, eq(licenseActivations.licenseId, licenses.id))
    .where(and(eq(licenseActivations.id, activationId), eq(licenses.userId, user.id)))
    .get();
  if (row) await db.delete(licenseActivations).where(eq(licenseActivations.id, row.id));
  revalidatePath("/account");
}

export async function openBillingPortal() {
  const user = await requireUser();
  if (!user.creemCustomerId) redirect("/account?billing=none");
  const url = await createCustomerPortalLink(user.creemCustomerId);
  redirect(url);
}
