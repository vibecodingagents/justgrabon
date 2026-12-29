(() => {
  const banner = document.querySelector("#consent");
  if (!banner) return;
  const { ga, gtm, pixel, member } = banner.dataset;
  const thanks = location.pathname === "/thanks";
  const checkout = thanks
    ? new URLSearchParams(location.search).get("checkout_id") || ""
    : "";
  if (thanks) history.replaceState(null, "", location.pathname);
  const key = "jgo-consent-v2:" + [ga, gtm, pixel].join(":");
  let started = false;
  const choice = () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  function save(v) {
    try {
      localStorage.setItem(key, v);
    } catch {}
  }
  document.querySelector("#reset").onclick = () => {
    save("");
    location.reload();
  };
  document.querySelector("#decline").onclick = () => {
    save("no");
    banner.hidden = true;
  };
  document.querySelector("#accept").onclick = () => {
    save("yes");
    start();
  };
  function load(src) {
    const s = document.createElement("script");
    s.async = true;
    s.src = src;
    document.head.append(s);
  }
  function start() {
    if (started) return;
    started = true;
    banner.hidden = true;
    const layer = (window.dataLayer = window.dataLayer || []);
    function tag() {
      layer.push(arguments);
    }
    if (gtm) {
      layer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      load("https://www.googletagmanager.com/gtm.js?id=" + gtm);
    }
    if (ga) {
      window.gtag = tag;
      tag("js", new Date());
      tag("config", ga, { page_location: location.origin + location.pathname });
      load("https://www.googletagmanager.com/gtag/js?id=" + ga);
    }
    if (pixel) {
      const fb =
        (window.fbq =
        window._fbq =
          function () {
            fb.callMethod
              ? fb.callMethod.apply(fb, arguments)
              : fb.queue.push(arguments);
          });
      fb.push = fb;
      fb.loaded = true;
      fb.version = "2.0";
      fb.queue = [];
      fb("set", "autoConfig", false, pixel);
      fb("init", pixel);
      fb("track", "PageView");
      load("https://connect.facebook.net/en_US/fbevents.js");
    }
    function emit(event, items, extra = {}) {
      const data = {
        items,
        currency: "USD",
        value:
          Math.round(
            items.reduce((s, p) => s + p.price * p.quantity, 0) * 100,
          ) / 100,
        ...extra,
      };
      if (ga) tag("event", event, { ...data, send_to: ga });
      if (gtm) {
        layer.push({ ecommerce: null });
        layer.push({ event, ecommerce: data });
      }
      const meta = {
        view_item: "ViewContent",
        add_to_cart: "AddToCart",
        begin_checkout: "InitiateCheckout",
        purchase: "Purchase",
      }[event];
      if (pixel && meta) {
        const details = {
          currency: "USD",
          value: data.value,
          content_type: "product",
          content_ids: items.map((i) => i.item_id),
          contents: items.map((i) => ({
            id: i.item_id,
            quantity: i.quantity,
            item_price: i.price,
          })),
        };
        if (data.transaction_id)
          window.fbq("track", meta, details, { eventID: data.transaction_id });
        else window.fbq("track", meta, details);
      }
    }
    const item = (d) => ({
      item_id: d.add || d.buy,
      item_name: d.name,
      price: Number(d.price),
      quantity: 1,
    });
    document.querySelectorAll("[data-product]").forEach(a=>a.addEventListener("click",()=>{
      const card=a.closest("[data-price]");
      if(card) emit("select_item",[{item_id:a.dataset.product,item_name:card.dataset.title,price:Number(card.dataset.price)/100,quantity:1}]);
    }));
    const product = document.querySelector("[data-add]");
    if (location.pathname.startsWith("/products/") && product)
      emit("view_item", [item(product.dataset)]);
    window.addEventListener("store:add", (e) =>
      emit("add_to_cart", [item(e.detail)]),
    );
    document
      .querySelectorAll("[data-buy],[data-cart-checkout]")
      .forEach((form) => {
        const items = form.dataset.items
          ? JSON.parse(form.dataset.items)
          : [item(form.dataset)];
        if (form.hasAttribute("data-cart-checkout")) emit("view_cart", items);
        form.addEventListener("submit", () => emit("begin_checkout", items));
      });
    async function purchase(attempt = 0) {
      if (choice() !== "yes") return;
      try {
        const res = await fetch("/api/conversion", {
          method: "POST",
          headers: { "x-store-consent": "yes", "x-checkout": checkout },
        });
        if (res.status === 200) {
          const data = await res.json();
          emit("purchase", data.items, data);
          return;
        }
      } catch {}
      if (thanks && attempt < 5) setTimeout(() => purchase(attempt + 1), 2500);
    }
    if (checkout || member === "yes") purchase();
  }
  if (!choice()) banner.hidden = false;
  if (choice() === "yes") start();
})();
