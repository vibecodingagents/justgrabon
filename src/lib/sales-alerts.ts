import { address } from "./payments";
import { cfg, send, type Sale } from "./store";

export const salesRecipient = () => address(cfg.ADMIN_EMAIL);

type AlertOrder = Pick<Sale, "id" | "total" | "title" | "mode" | "created">;

// The destination always comes from the Worker, never from a checkout or a form.
export async function sendSalesAlert(order?: AlertOrder) {
  const to = salesRecipient();
  if (!to) throw Error("Admin email is not configured");
  const test = !order || order.mode !== "live";
  const amount = "$" + ((order?.total ?? 1900) / 100).toFixed(2) + " USD";
  const subject = (test ? "[TEST] " : "") + "JustGrabOn sale · " + amount;
  const time = new Date(
    order ? order.created * 1000 : Date.now(),
  ).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
  await send(
    to,
    subject,
    [
      !order
        ? "Sample notification. No order was created or payment taken."
        : order.mode === "admin-preview"
          ? "Planner test purchase. No payment was taken. Open your customer library to download the Planner: " +
            cfg.SITE_URL +
            "/account"
          : test
            ? "Creem test order. No real payment was taken."
            : "A customer completed a purchase on JustGrabOn.",
      "",
      "Products: " + (order?.title ?? "Example digital download"),
      "Order total: " + amount,
      "Order ID: " + (order?.id ?? "SAMPLE"),
      "Time: " + time + " IST",
      "",
      "View orders in your dashboard",
      cfg.SITE_URL + "/admin",
    ].join("\n"),
  );
}
