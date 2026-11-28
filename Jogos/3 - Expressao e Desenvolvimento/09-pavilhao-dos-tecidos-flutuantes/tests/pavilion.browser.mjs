import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const buildRoot = process.env.PAVILHAO_BUILD_ROOT;
const source = buildRoot
  ? pathToFileURL(resolve(buildRoot) + "/")
  : new URL("../dist/", import.meta.url);
const types = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css" };
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://127.0.0.1");
    const file = new URL(url.pathname === "/" ? "index.html" : "." + url.pathname, source);
    if (!file.href.startsWith(source.href)) throw new Error("Fora do diretório de teste");
    const data = await readFile(file);
    response.writeHead(200, { "Content-Type": types[extname(file.pathname)] ?? "application/octet-stream" });
    response.end(data);
  } catch {
    response.writeHead(404).end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  await page.goto(base);
  await page.getByRole("button", { name: /Entrar no ambiente/ }).tap();
  await page.waitForFunction(() => document.querySelector("#world")?.dataset.ready === "true");
  await page.locator("[data-tool=wind]").tap();
  const windPanel = await page.locator("#panel").boundingBox();
  assert.ok(windPanel.y > 844 * 0.66, "O painel de vento deve manter livre a região onde se vê o tecido");

  const active = page.getByRole("combobox", { name: "Painel ativo" });
  await active.focus();
  await active.press("ArrowDown");
  assert.equal(await active.inputValue(), "1");
  const wind = page.getByRole("slider", { name: "Vento suave" });
  await wind.fill("0.8");
  await page.getByRole("button", { name: "Sem vento" }).tap();
  assert.equal(await wind.inputValue(), "0");
  await page.getByRole("button", { name: "Enquadrar tecido" }).tap();
  if (process.env.PAVILHAO_CAPTURE_DIR) {
    await mkdir(process.env.PAVILHAO_CAPTURE_DIR, { recursive: true });
    await page.waitForTimeout(1100);
    await page.screenshot({ path: join(process.env.PAVILHAO_CAPTURE_DIR, "vento-retrato-390x844.png") });
  }
  await page.locator("[data-tool=move]").tap();
  assert.equal(await page.getByRole("combobox", { name: "Painel ativo" }).inputValue(), "1");
  await page.getByRole("button", { name: "Aproximar" }).tap();
  await page.locator("[data-tool=cut]").tap();
  assert.equal(await page.getByRole("combobox", { name: "Painel ativo" }).inputValue(), "1");
  await page.getByRole("button", { name: "Criar abertura" }).tap();
  assert.equal(await page.evaluate(() => window.__experience.state.sceneState.strings.cut), "1:9");

  await page.setViewportSize({ width: 360, height: 640 });
  const windTool = page.getByRole("button", { name: "Vento", exact: true });
  await windTool.focus();
  await windTool.press("Space");
  assert.equal(await windTool.getAttribute("aria-expanded"), "true");
  const focusInPanel = await page.evaluate(() => document.querySelector("#panel").contains(document.activeElement));
  assert.equal(focusInPanel, true);
  await page.keyboard.press("Escape");
  assert.equal(await windTool.getAttribute("aria-expanded"), "false");
  assert.equal(await windTool.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.getByRole("button", { name: "Pausar", exact: true }).count(), 1);
  assert.deepEqual(errors, []);
  console.log("Pavilhão: retrato 390 × 844 e 360 × 640, seleção, vento, abertura e foco verificados.");
} finally {
  await browser?.close();
  server.close();
}
