import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../public/seo-directory/widget.js", import.meta.url), "utf8");

class Node {
  constructor(tag) { this.tag = tag; this.children = []; this.attributes = {}; this.style = { setProperty() {} }; this.hidden = false; this.text = ""; }
  set textContent(value) { this.text = value; this.children = []; }
  get textContent() { return this.text; }
  appendChild(child) { this.children.push(child); return child; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  addEventListener(type, handler) { this["on" + type] = handler; }
  all(tag) { return this.children.flatMap((child) => [...(child.tag === tag ? [child] : []), ...child.all(tag)]); }
}

async function run(response) {
  const mount = new Node("div");
  mount.setAttribute("data-key", "abc");
  const requests = [];
  const document = {
    readyState: "complete",
    head: new Node("head"),
    body: new Node("body"),
    createElement: (tag) => new Node(tag),
    getElementById: () => null,
    querySelectorAll: () => [mount],
  };
  const fetch = async (url, options) => { requests.push({ url, options }); return response; };
  vm.runInNewContext(source, { window: {}, document, fetch, setTimeout: (run) => run() });
  await new Promise((resolve) => setImmediate(resolve));
  return { mount, requests };
}

const ok = (data) => ({ ok: true, json: async () => ({ success: true, data }) });
const page = (title, url, city) => ({ title, url, city, service: "Tax planning", tier: "CORE_SERVICE" });

test("renders crawlable links and drops unsafe ones", async () => {
  const { mount, requests } = await run(ok({ pages: [page("A", "https://x.test/a/", "One"), page("Bad", "javascript:alert(1)", "Two")] }));
  assert.equal(requests[0].url, "https://mypowerly.com/v1/api/seo-engine/widget/abc/menu.json");
  assert.equal(requests[0].options.credentials, "omit");
  assert.deepEqual(mount.all("a").map((a) => a.href), ["https://x.test/a/"]);
});

test("filtering hides links without removing them", async () => {
  const { mount } = await run(ok({ pages: [page("A", "https://x.test/a/", "One"), page("B", "https://x.test/b/", "Two")] }));
  const button = (label) => mount.all("button").find((node) => node.textContent === label);
  button("Two").onclick();
  assert.deepEqual(mount.all("li").map((li) => li.hidden), [true, false]);
  assert.equal(button("Two").getAttribute("aria-pressed"), "true");
  assert.equal(button("All cities").getAttribute("aria-pressed"), "false");
  button("All cities").onclick();
  assert.deepEqual(mount.all("li").map((li) => li.hidden), [false, false]);
});

test("shows a short message when the feed keeps failing", async () => {
  const { mount } = await run({ ok: false, status: 500 });
  assert.equal(mount.children.length, 0);
  assert.match(mount.textContent, /could not be loaded/);
  assert.equal(mount.getAttribute("data-msd"), "failed");
});

test("uses the business name and hides links off the client domain", async () => {
  const { mount } = await run(ok({ business_name: "Acme", domain: "x.test", pages: [page("A", "https://www.x.test/a/", "One"), page("B", "https://y.test/b/", "Two")] }));
  assert.equal(mount.all("h2")[0].textContent, "Acme");
  assert.deepEqual(mount.all("a").map((a) => a.href), ["https://www.x.test/a/"]);
});
