/*
 * Local SEO directory: links from a client's website to its released pages.
 *
 *   <div data-seo-directory data-key="PUBLIC_WIDGET_KEY"></div>
 *   <script async src="https://WIDGET_HOST/seo-directory/widget.js"></script>
 *
 * Links are ordinary <a href> elements in the host page (no iframe) so search
 * engines can follow them. Nothing is tracked and no cookies are sent. On any
 * failure the mount element is left as it was.
 */
(function () {
  "use strict";
  if (window.MyPowerlySeoDirectory) return;

  var API = "https://mypowerly.com/v1";
  var GROUPS = [["CORE_SERVICE", "Services"], ["CITY_HUB", "Locations"], ["HYPER_LOCAL", "Local services"]];
  var CSS =
    ".msd{--msd-c:#1f4b80;font:inherit;text-align:start}" +
    ".msd h2{margin:0 0 12px;font-size:1.25em}.msd h3{margin:16px 0 6px;font-size:1em}" +
    ".msd ul{list-style:none;margin:0;padding:0;display:grid;gap:6px 20px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}" +
    ".msd a{color:var(--msd-c);text-decoration:underline}" +
    ".msd select{font:inherit;min-height:40px;margin:0 8px 8px 0;padding:0 8px;border:1px solid #bbb;border-radius:8px;background:#fff;color:#111;max-width:100%}" +
    ".msd [hidden]{display:none!important}";

  function el(tag, text) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function safeUrl(value) {
    return typeof value === "string" && /^https?:\/\//i.test(value) ? value : null;
  }

  function filter(label, values, onChange) {
    var select = el("select");
    select.setAttribute("aria-label", label);
    [""].concat(values).forEach(function (value) {
      var option = el("option", value || label);
      option.value = value;
      select.appendChild(option);
    });
    select.addEventListener("change", onChange);
    return select;
  }

  function unique(pages, field) {
    return pages
      .map(function (page) { return page[field]; })
      .filter(function (value, index, all) { return value && all.indexOf(value) === index; })
      .sort();
  }

  function render(mount, data) {
    var pages = (data.pages || []).filter(function (page) { return page && page.title && safeUrl(page.url); });
    if (!pages.length) return;

    var root = el("nav");
    root.className = "msd";
    root.setAttribute("aria-label", "Areas we serve");
    var color = data.branding && data.branding.primary_color;
    if (/^#[0-9a-f]{3,8}$/i.test(color || "")) root.style.setProperty("--msd-c", color);
    root.appendChild(el("h2", mount.getAttribute("data-heading") || "Areas we serve"));

    var items = [];
    var sections = [];
    var city = null;
    var service = null;
    // Filtering only hides links; every link stays in the document.
    function apply() {
      items.forEach(function (item) {
        item.node.hidden = !!((city && city.value && item.page.city !== city.value) || (service && service.value && item.page.service !== service.value));
      });
      sections.forEach(function (section) {
        section.node.hidden = section.items.every(function (item) { return item.node.hidden; });
      });
    }
    var cities = unique(pages, "city");
    var services = unique(pages, "service");
    if (cities.length > 1) root.appendChild((city = filter("All cities", cities, apply)));
    if (services.length > 1) root.appendChild((service = filter("All services", services, apply)));

    GROUPS.forEach(function (group) {
      var matching = pages.filter(function (page) { return page.tier === group[0]; });
      if (!matching.length) return;
      var section = el("div");
      var list = el("ul");
      var own = [];
      section.appendChild(el("h3", group[1]));
      section.appendChild(list);
      matching.forEach(function (page) {
        var li = el("li");
        var link = el("a", page.title);
        link.href = page.url;
        li.appendChild(link);
        list.appendChild(li);
        own.push({ node: li, page: page });
      });
      items = items.concat(own);
      sections.push({ node: section, items: own });
      root.appendChild(section);
    });

    // Shown to every visitor, never filtered by how they might rate.
    if (safeUrl(data.google_review_url)) {
      var review = el("a", "Review us on Google");
      review.href = data.google_review_url;
      review.target = "_blank";
      review.rel = "noopener noreferrer";
      var paragraph = el("p");
      paragraph.appendChild(review);
      root.appendChild(paragraph);
    }

    if (!document.getElementById("msd-style")) {
      var style = el("style", CSS);
      style.id = "msd-style";
      document.head.appendChild(style);
    }
    mount.textContent = "";
    mount.appendChild(root);
  }

  function load(mount) {
    var key = mount.getAttribute("data-key");
    if (!key || mount.getAttribute("data-msd")) return;
    mount.setAttribute("data-msd", "loading");
    var api = (mount.getAttribute("data-api") || API).replace(/\/+$/, "");
    fetch(api + "/api/seo-engine/widget/" + encodeURIComponent(key) + "/menu.json", { credentials: "omit" })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (body) {
        if (body && body.success && body.data) render(mount, body.data);
        mount.setAttribute("data-msd", "done");
      })
      .catch(function () {
        mount.setAttribute("data-msd", "failed");
      });
  }

  function scan() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-seo-directory]"), load);
  }

  function start() {
    scan();
    // Single-page sites add the mount after this script has run.
    if (window.MutationObserver) new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  }

  window.MyPowerlySeoDirectory = { scan: scan };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
