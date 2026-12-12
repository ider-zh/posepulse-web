import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const base = process.env.FACE_CHECK_BASE ?? "http://127.0.0.1:5173/";
try {
  for (const backend of ["worker", "main"]) {
    const context = await browser.newContext({
      ignoreHTTPSErrors: process.env.ALLOW_SELF_SIGNED_TEST === "1",
    });
    const page = await context.newPage();
    const external = [];
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(base).origin) route.continue();
      else {
        external.push(url.href);
        route.abort();
      }
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(new URL(`face-check.html?backend=${backend}`, base).href);
    await page.getByRole("button", { name: "运行正样本验证" }).click();
    await page.waitForFunction(
      () => {
        const e = document.querySelector('[data-testid="report"]');
        return e && JSON.parse(e.textContent).frames === 3;
      },
      null,
      { timeout: 120000 },
    );
    const report = JSON.parse(await page.getByTestId("report").textContent());
    const paths = await page.locator('svg [data-feature="mesh"]').count();
    console.log(
      JSON.stringify({
        base,
        backend,
        ...report,
        meshPaths: paths,
        pageErrors: errors,
        externalRequests: external,
      }),
    );
    if (
      !report.fresh ||
      report.faces < 1 ||
      report.points < 468 ||
      !paths ||
      !report.otherModelsOff ||
      errors.length ||
      external.length
    )
      throw Error(`${backend} positive fixture failed`);
    await context.close();
  }
  const context = await browser.newContext({
    ignoreHTTPSErrors: process.env.ALLOW_SELF_SIGNED_TEST === "1",
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        window.__captureCalls = (window.__captureCalls ?? 0) + 1;
        const image = new Image();
        image.src = new URL("/fixtures/portrait.jpg", location.href).href;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const draw = () => canvas.getContext("2d").drawImage(image, 0, 0);
        draw();
        const stream = canvas.captureStream(10),
          timer = setInterval(draw, 100);
        stream
          .getVideoTracks()[0]
          .addEventListener("ended", () => clearInterval(timer));
        return stream;
      },
    });
  });
  await page.goto(base);
  await page.getByRole("checkbox", { name: /脸部关键点/ }).click();
  await page.getByRole("button", { name: "开启摄像头" }).click();
  await page
    .getByText(/正在绘制 1 张脸 · 478 个关键点/)
    .waitFor({ timeout: 120000 });
  const track = await page
    .locator("video")
    .evaluate((video) => video.srcObject.getVideoTracks()[0].id);
  await page.getByText('加载与帧诊断',{exact:true}).click();
  await page
    .getByRole("button", { name: "重试推理（保留摄像头）", exact: true })
    .click();
  await page
    .getByText(/正在绘制 1 张脸 · 478 个关键点/)
    .waitFor({ timeout: 120000 });
  const retryTrack = await page
    .locator("video")
    .evaluate((video) => video.srcObject.getVideoTracks()[0].id);
  await page.getByRole("button", {name:"重试推理（保留摄像头）",exact:true}).click();
  await page
    .getByText(/正在绘制 1 张脸 · 478 个关键点/)
    .waitFor({ timeout: 120000 });
  const secondRetryTrack = await page
    .locator("video")
    .evaluate((video) => video.srcObject.getVideoTracks()[0].id);
  const calls = await page.evaluate(() => window.__captureCalls);
  const mesh = await page.locator('svg [data-feature="mesh"]').count();
  console.log(
    JSON.stringify({
      base,
      entry: "normal app with real canvas MediaStream fixture",
      faces: 1,
      points: 478,
      meshPaths: mesh,
      captureCalls: calls,
      sameTrackAfterRetry: track === retryTrack,
      sameTrackAfterSecondRetry: track === secondRetryTrack,
    }),
  );
  if (calls !== 1 || track !== retryTrack || track !== secondRetryTrack || !mesh)
    throw Error("Normal entry capture preservation failed");
  await page.getByRole("button", { name: "停止观察", exact: true }).click();
  await context.close();
} finally {
  await browser.close();
}
