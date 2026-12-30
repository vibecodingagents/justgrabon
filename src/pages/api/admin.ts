import type { APIRoute } from "astro";
import { coverType, productExtension, digest } from "../../lib/uploads";
import { sendSalesAlert } from "../../lib/sales-alerts";
import { allowed, cfg, demo, query, user, type Product } from "../../lib/store";
export const POST: APIRoute = async ({ request, cookies, url, redirect }) => {
  if (!(await user(cookies, url)).admin)
    return new Response("Forbidden", { status: 403 });
  const error = (s: string) =>
    new Response(s + " Go back to edit the form.", { status: 400 });
  if (Number(request.headers.get("content-length")) > 28000000)
    return error("Upload exceeds 28 MB.");
  const f = await request.formData();
  const field = (k: string) => String(f.get(k) || "").trim();
  if (field("action") === "test-sales-alert") {
    const result = (status: string) =>
      redirect("/admin?alert=" + status + "#sales-alerts", 303);
    if (demo(url)) return result("unavailable");
    if (!(await allowed("admin:test-sales-alert", 3))) return result("limit");
    try {
      await sendSalesAlert();
      return result("sent");
    } catch {
      return result("unavailable");
    }
  }
  if (field("action") === "copy") {
    const fields = ["headline", "accent", "intro"].map(field);
    if (fields.some((v, i) => !v || v.length > (i === 2 ? 200 : 40)))
      return error("Invalid homepage text.");
    await query(
      "UPDATE copy SET headline=?,accent=?,intro=? WHERE id=1",
      ...fields,
    ).run();
    return redirect("/admin?saved=1", 303);
  }
  const slug = field("slug"),
    price = Math.round(Number(field("price")) * 100),
    creem = field("creem"),
    published = field("published") ? 1 : 0;
  if (
    !/^[a-z0-9][a-z0-9-]{0,70}$/.test(slug) ||
    !Number.isSafeInteger(price) ||
    price <= 0 ||
    price > 10000000
  )
    return error("Check the slug and USD price.");
  const prev = await query(
    "SELECT * FROM products WHERE slug=?",
    slug,
  ).first<Product>();
  if ((prev?.slug || "") !== field("original"))
    return error("Slug already used or changed.");
  const converting = !!prev?.is_sample && field("convert") === "yes";
  const sample = prev?.is_sample && !converting ? 1 : 0;
  const requireDelivery = converting || (published && !sample);
  const fields = [
    "title",
    "category",
    "format",
    "description",
    "contents",
    "alt",
  ].map(field);
  if (fields.some((v, i) => !v || v.length > [110, 32, 34, 3000, 3000, 180][i]))
    return error("Check product text and alt text.");
  if (
    creem &&
    (await query(
      "SELECT slug FROM products WHERE creem=? AND slug!=?",
      creem,
      slug,
    ).first())
  )
    return error("That Creem ID is already used.");
  if (
    requireDelivery &&
    !/^prod_[A-Za-z0-9_-]+$/.test(creem) &&
    !(demo(url) && creem.startsWith("demo_"))
  )
    return error("Enter the matching Creem product ID.");
  let file = prev?.file || "",
    cover = prev?.cover || "";
  const upload = f.get("file"),
    pic = f.get("cover");
  // Validate both files before writing either one to storage.
  let coverUpload: { key: string; body: ArrayBuffer; mime: string } | undefined;
  let productUpload: { key: string; body: ArrayBuffer } | undefined;
  if (pic instanceof File && pic.size) {
    if (pic.size > 2000000) return error("Use JPG, WebP or PNG up to 2 MB.");
    const body = await pic.arrayBuffer();
    const ext = coverType(new Uint8Array(body), pic.type);
    if (!ext) return error("The cover does not match a supported image format.");
    const key = "covers/" + crypto.randomUUID() + "." + ext;
    coverUpload = { key, body, mime: pic.type };
    cover = "/" + key;
  }
  if (upload instanceof File && upload.size) {
    if (upload.size > 25000000) return error("File exceeds 25 MB.");
    const body = await upload.arrayBuffer();
    const ext = productExtension(upload.name, new Uint8Array(body));
    if (!ext) return error("Unsupported or unsafe file. Use a validated ZIP, PDF, PNG, JPG, WebP, TXT, CSV or MD.");
    file = "products/" + crypto.randomUUID() + "." + ext;
    productUpload = { key: file, body };
  }
  if ((requireDelivery && (!cover || !file)) || (published && !cover))
    return error("Add a file and cover before publishing.");
  if (coverUpload) await cfg.FILES.put(coverUpload.key, coverUpload.body, {
    httpMetadata: { contentType: coverUpload.mime },
    customMetadata: { sha256: await digest(coverUpload.body) },
  });
  if (productUpload) await cfg.FILES.put(productUpload.key, productUpload.body, {
    httpMetadata: { contentType: "application/octet-stream" },
    customMetadata: { sha256: await digest(productUpload.body) },
  });
  await query(
    `INSERT INTO products(slug,title,category,format,description,contents,alt,price,cover,creem,file,published,is_sample) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
 ON CONFLICT(slug) DO UPDATE SET title=excluded.title,category=excluded.category,format=excluded.format,description=excluded.description,contents=excluded.contents,alt=excluded.alt,price=excluded.price,cover=excluded.cover,creem=excluded.creem,file=excluded.file,published=excluded.published,is_sample=excluded.is_sample`,
    slug,
    ...fields,
    price,
    cover,
    creem || null,
    file,
    published,
    sample,
  ).run();
  return redirect("/admin?saved=1", 303);
};
