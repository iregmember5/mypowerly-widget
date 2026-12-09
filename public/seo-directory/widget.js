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
    ".msd [role=group]{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}" +
    ".msd button{font:inherit;font-size:.875em;min-height:40px;padding:0 14px;border:1px solid currentColor;border-radius:999px;background:transparent;color:inherit;cursor:pointer}" +
    ".msd button[aria-pressed=true]{background:var(--msd-c);border-color:var(--msd-c);color:#fff}" +
    ".msd button:focus-visible,.msd a:focus-visible{outline:2px solid var(--msd-c);outline-offset:2px}" +
    ".msd [hidden]{display:none!important}";

  function el(tag, text) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function safeUrl(value) {
    return typeof value === "string" && /^https?:\/\//i.test(value) ? value : null;
  }

  // A row of toggle buttons; the first one clears the filter.
  function pills(label, allLabel, options, onSelect) {
    var row = el("div");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", label);
    var buttons = [["", allLabel]].concat(options).map(function (option) {
      var button = el("button", option[1]);
      button.type = "button";
      button.setAttribute("aria-pressed", option[0] ? "false" : "true");
      button.addEventListener("click", function () {
        buttons.forEach(function (other) { other.setAttribute("aria-pressed", other === button ? "true" : "false"); });
        onSelect(option[0]);
      });
      row.appendChild(button);
      return button;
    });
    return row;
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
    var chosen = { tier: "", city: "", service: "" };
    var status = el("p");
    status.setAttribute("role", "status");
    status.hidden = true;
    // Filtering only hides links; every link stays in the document.
    function apply() {
      var shown = 0;
      items.forEach(function (item) {
        item.node.hidden = Object.keys(chosen).some(function (field) { return chosen[field] && item.page[field] !== chosen[field]; });
        if (!item.node.hidden) shown++;
      });
      sections.forEach(function (section) {
        section.node.hidden = section.items.every(function (item) { return item.node.hidden; });
      });
      status.textContent = !chosen.tier && !chosen.city && !chosen.service ? "" : shown ? shown + (shown === 1 ? " page" : " pages") : "No pages match these filters.";
      status.hidden = !status.textContent;
    }
    function addFilter(field, label, allLabel, options) {
      if (options.length > 1) root.appendChild(pills(label, allLabel, options, function (value) { chosen[field] = value; apply(); }));
    }
    var named = function (value) { return [value, value]; };
    addFilter("tier", "Page type", "All", GROUPS.filter(function (group) { return pages.some(function (page) { return page.tier === group[0]; }); }));
    addFilter("city", "City", "All cities", unique(pages, "city").map(named));
    addFilter("service", "Service", "All services", unique(pages, "service").map(named));
    root.appendChild(status);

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
