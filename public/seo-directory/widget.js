/*
 * Local SEO directory: links from a client's website to its released pages.
 *
 *   <div data-seo-directory data-key="PUBLIC_WIDGET_KEY"></div>
 *   <script async src="https://WIDGET_HOST/seo-directory/widget.js"></script>
 *
 * Links are ordinary <a href> elements in the host page (no iframe) so search
 * engines can follow them. Nothing is tracked and no cookies are sent. If the
 * feed still fails after retries, an empty mount shows a short message.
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
    ".msd button[aria-pressed=true]{background:var(--msd-c);border-color:var(--msd-c);color:var(--msd-on,#fff)}" +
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

  // Links must stay on the client's own domain, when the feed names it.
  function onDomain(url, domain) {
    if (!domain) return true;
    var host = url.split("/")[2].toLowerCase().replace(/^www\./, "");
    return host === String(domain).toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  }

  // White or dark text, whichever reads better on the brand colour.
  function textOn(hex) {
    var full = hex.length < 6 ? hex.slice(1, 4).replace(/./g, "$&$&") : hex.slice(1, 7);
    var n = parseInt(full, 16);
    return (n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 150 ? "#111" : "#fff";
  }

  function render(mount, data) {
    var all = (data.pages || []).filter(function (page) { return page && page.title && safeUrl(page.url); });
    var pages = all.filter(function (page) { return onDomain(page.url, data.domain); });
    if (pages.length < all.length && window.console) console.warn("SEO directory: hid links that are not on " + data.domain);
    if (!pages.length) return;

    var root = el("nav");
    root.className = "msd";
    root.setAttribute("aria-label", "Areas we serve");
    var color = data.branding && data.branding.primary_color;
    if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color || "")) {
      root.style.setProperty("--msd-c", color);
      root.style.setProperty("--msd-on", textOn(color));
    }
    var font = data.branding && data.branding.font_family;
    if (/^[a-z0-9 -]{1,60}$/i.test(font || "")) root.style.setProperty("font-family", '"' + font + '", sans-serif');
    var logo = data.branding && data.branding.logo_url;
    if (/^https:\/\//i.test(logo || "")) {
      var image = el("img");
      image.src = logo;
      image.alt = "";
      image.setAttribute("style", "max-height:40px;max-width:180px");
      root.appendChild(image);
    }
    root.appendChild(el("h2", mount.getAttribute("data-heading") || data.business_name || "Areas we serve"));
    var description = mount.getAttribute("data-description");
    if (description) root.appendChild(el("p", description));

    var items = [];
    var sections = [];
    var chosen = { tier: "", city: "", service: "" };
    var status = el("p");
    status.setAttribute("role", "status");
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
      status.textContent = shown ? shown + (shown === 1 ? " page" : " pages") : "No pages match these filters.";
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
    apply();

    // Shown to every visitor, never filtered by how they might rate.
    if (safeUrl(data.google_review_url)) {
      var review = el("a", "Leave a Google review");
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
    var url = api + "/api/seo-engine/widget/" + encodeURIComponent(key) + "/menu.json";
    (function attempt(tries) {
      fetch(url, { credentials: "omit" })
        .then(function (response) {
          if (!response.ok) {
            // A wrong key will not fix itself; only server trouble is retried.
            if (response.status < 500 && response.status !== 429) tries = 2;
            throw new Error("HTTP " + response.status);
          }
          return response.json();
        })
        .then(function (body) {
          if (body && body.success && body.data) render(mount, body.data);
          mount.setAttribute("data-msd", "done");
        })
        .catch(function () {
          if (tries < 2) return setTimeout(function () { attempt(tries + 1); }, 2000 * (tries + 1));
          mount.setAttribute("data-msd", "failed");
          // Only replace an empty mount; fallback content the site put there stays.
          if (!String(mount.textContent || "").trim()) mount.textContent = "Our service areas could not be loaded. Please refresh to try again.";
        });
    })(0);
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
