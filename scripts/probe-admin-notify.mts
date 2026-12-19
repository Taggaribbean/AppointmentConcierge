import { sql } from "~/db";
import { queueAdminPurchaseNotification } from "~/lib/admin-notify";
await queueAdminPurchaseNotification({
  product: "QA TEST PRODUCT",
  tier: "bronze",
  amount: 80,
  customerEmail: "qa-admin-notify@example.com",
  orderId: "qa-0000",
});
const rows = await sql`SELECT to_email, subject FROM pending_emails WHERE to_email LIKE 'tages%' OR subject LIKE '%Nuovo acquisto%' OR subject LIKE '%QA TEST%' ORDER BY id DESC LIMIT 5`;
console.log("ADMIN QUEUE ROWS:", JSON.stringify(rows));
// cleanup this assertion probe
await sql`DELETE FROM pending_emails WHERE order_id_raw IS NOT NULL`; // no-op guard
process.exit(0);
