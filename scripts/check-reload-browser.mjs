import { chromium } from "@playwright/test";
const base = process.env.FACE_CHECK_BASE ?? "http://127.0.0.1:5173/";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    ignoreHTTPSErrors: process.env.ALLOW_SELF_SIGNED_TEST === "1",
  });
  await context.grantPermissions(["camera"], { origin: new URL(base).origin });
  let calls = 0;
  await context.exposeBinding("__reportCapture", () => {
    calls++;
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        window.__captureCalls = (window.__captureCalls ?? 0) + 1;
        await window.__reportCapture();
        if (sessionStorage.getItem("fixture-deny") === "1")
          throw new DOMException("Fixture denied", "NotAllowedError");
        const image = new Image();
        image.src = new URL("/fixtures/portrait.jpg", location.href).href;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const draw = () => canvas.getContext("2d").drawImage(image, 0, 0);
        draw();
        const stream = canvas.captureStream(10);
        const timer = setInterval(draw, 100);
        stream
          .getVideoTracks()[0]
          .addEventListener("ended", () => clearInterval(timer));
        return stream;
      },
    });
  });
  const page = await context.newPage();
  await page.goto(base);
  const off = async (p) => {
    await p.getByRole("button", { name: "开启摄像头", exact: true }).waitFor();
    await p.waitForTimeout(300);
  };
  const drawn = async () =>
    page
      .getByText(/正在绘制 1 张脸 · 478 个关键点/)
      .waitFor({ timeout: 120000 });
  await off(page);
  if (calls !== 0) throw Error("Fresh page auto-started");
  await page.getByRole("checkbox", { name: /双手手指骨架/ }).click();
  await page.getByRole("checkbox", { name: /脸部关键点/ }).click();
  await page.getByLabel("脸部显示样式").selectOption("contours");
  await page.locator("#range").focus();
  await page.keyboard.press("End");
  await page.getByRole("button", { name: "开启摄像头", exact: true }).click();
  await drawn();
  if (calls !== 1) throw Error("Explicit start duplicated");
  await page.reload();
  await drawn();
  const restored = {
    face: await page.getByRole("checkbox", { name: /脸部关键点/ }).isChecked(),
    hands: await page
      .getByRole("checkbox", { name: /双手手指骨架/ })
      .isChecked(),
    style: await page.getByLabel("脸部显示样式").inputValue(),
    backend: await page.getByTestId("runtime-status").getAttribute("data-backend"),
    threshold: await page.locator("#range").inputValue(),
  };
  if (
    calls !== 2 ||
    !restored.face ||
    !restored.hands ||
    restored.style !== "contours" ||
    restored.backend !== "worker" ||
    restored.threshold !== "60"
  )
    throw Error("Reload settings/capture restoration failed");
  if ((await page.evaluate(() => window.__captureCalls)) !== 1)
    throw Error("More than one request in reload document");
  await page.getByRole("button", { name: "停止观察", exact: true }).click();
  await page.reload();
  await off(page);
  if (calls !== 2) throw Error("Restarted after explicit Stop");
  await page.getByRole("button", { name: "开启摄像头", exact: true }).click();
  await drawn();
  const popupPromise = page.waitForEvent("popup");
  await page.evaluate((url) => window.open(url, "_blank"), base);
  const popup = await popupPromise;
  await popup.waitForLoadState();
  await off(popup);
  await popup.reload();
  await off(popup);
  if (calls !== 3) throw Error("Copied opener intent started a fresh tab");
  await popup.close();
  await page.addInitScript(() => {
    const query = navigator.permissions.query.bind(navigator.permissions);
    Object.defineProperty(navigator.permissions, "query", {
      value: (descriptor) =>
        descriptor.name === "camera"
          ? Promise.reject(
              new TypeError("Fixture unsupported camera permission query"),
            )
          : query(descriptor),
    });
  });
  await page.reload();
  await drawn();
  if (calls !== 4)
    throw Error(
      "Unsupported-query reload did not make exactly one justified attempt",
    );
  await page.evaluate(() => sessionStorage.setItem("fixture-deny", "1"));
  await page.reload();
  await off(page);
  if (calls !== 5) throw Error("Unsupported denied attempt count incorrect");
  await page.reload();
  await off(page);
  if (calls !== 5) throw Error("Automatically retried after denial");
  console.log(
    JSON.stringify({
      base,
      restored,
      successfulGrantedReloadRequests: 1,
      stoppedReloadRequests: 0,
      freshOpenerTabRequests: 0,
      freshOpenerTabReloadRequests: 0,
      unsupportedQueryReloadAttempts: 1,
      deniedSubsequentReloadRequests: 0,
      totalCaptureCalls: calls,
      realFacePoints: 478,
    }),
  );
  await context.close();
} finally {
  await browser.close();
}
