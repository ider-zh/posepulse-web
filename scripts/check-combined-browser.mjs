import { chromium } from "@playwright/test";
const base = process.env.FACE_CHECK_BASE ?? "http://127.0.0.1:5173/";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const { backend, mode, pose } of [
    { backend: "worker", mode: "combined", pose: false },
    { backend: "worker", mode: "multiple", pose: false },
    { backend: "main", mode: "combined", pose: false },
    { backend: "main", mode: "multiple", pose: false },
    { backend: "worker", mode: "combined", pose: true },
  ]) {
    const context = await browser.newContext({
      ignoreHTTPSErrors: process.env.ALLOW_SELF_SIGNED_TEST === "1",
    });
    const page = await context.newPage();
    const external = [];
    await context.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.origin === new URL(base).origin) route.continue();
      else {
        external.push(u.href);
        route.abort();
      }
    });
    await page.goto(
      new URL(
        `face-check.html?mode=${mode}&backend=${backend}&pose=${pose ? "1" : "0"}`,
        base,
      ).href,
    );
    await page.getByRole("button", { name: "运行正样本验证" }).click();
    await page.waitForFunction(
      () =>
        JSON.parse(document.querySelector('[data-testid="report"]').textContent)
          .frames === 3,
      null,
      { timeout: 120000 },
    );
    const report = JSON.parse(await page.getByTestId("report").textContent());
    const facePaths = await page.locator('svg [data-feature="mesh"]').count(),
      handPaths = await page.locator('svg [data-feature="hand"]').count();
    console.log(
      JSON.stringify({
        base,
        backend,
        mode,
        ...report,
        facePaths,
        handPaths,
        externalRequests: external,
      }),
    );
    if (
      report.faces !== 1 ||
      report.points !== 478 ||
      report.hands !== 2 ||
      report.handPoints.some((n) => n !== 21) ||
      !report.fresh ||
      !facePaths ||
      handPaths !== 2 ||
      external.length ||
      report.objectsStatus !== "observed" ||
      report.handStatus !== "observed" ||
      (pose && report.poseStatus !== "observed")
    )
      throw Error("Normal combined pipeline failed");
    await context.close();
  }
  const context = await browser.newContext({
      ignoreHTTPSErrors: process.env.ALLOW_SELF_SIGNED_TEST === "1",
    }),
    page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        window.__captureCalls = (window.__captureCalls ?? 0) + 1;
        const image = new Image();
        image.src = new URL("/fixtures/woman_hands.jpg", location.href).href;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const draw = () => canvas.getContext("2d").drawImage(image, 0, 0);
        draw();
        const stream = canvas.captureStream(10);
        setInterval(draw, 100);
        return stream;
      },
    });
  });
  await page.goto(base);
  await page
    .getByRole("button", { name: "显示脸部与双手" })
    .click();
  await page.getByRole("button", { name: "开启摄像头", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll('svg [data-feature="hand"]').length === 2 &&
      document.querySelectorAll('svg [data-feature="mesh"]').length === 1,
    null,
    { timeout: 120000 },
  );
  const track = await page
    .locator("video")
    .evaluate((v) => v.srcObject.getVideoTracks()[0].id);
  await page.getByText('加载与帧诊断',{exact:true}).click();
  await page.getByRole("button", {name:"重试推理（保留摄像头）",exact:true}).click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll('svg [data-feature="hand"]').length === 2 &&
      document.querySelectorAll('svg [data-feature="mesh"]').length === 1,
    null,
    { timeout: 120000 },
  );
  const after = await page
      .locator("video")
      .evaluate((v) => v.srcObject.getVideoTracks()[0].id),
    calls = await page.evaluate(() => window.__captureCalls);
  console.log(
    JSON.stringify({
      base,
      entry: "normal app combined synthetic MediaStream",
      facePaths: 1,
      handPaths: 2,
      captureCalls: calls,
      sameTrack: track === after,
    }),
  );
  if (calls !== 1 || track !== after) throw Error("Camera was replaced");
  await page.getByRole("button", { name: "停止观察", exact: true }).click();
  await context.close();
} finally {
  await browser.close();
}
