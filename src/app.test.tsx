// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./main";
beforeEach(() => {
  vi.stubGlobal("matchMedia",(media:string)=>({matches:false,media,addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn()}));
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
    clear: () => values.clear(),
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("normal UI entry and browser capabilities", () => {
  it("offers a unified content workflow without platform or verification toggles", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole('button',{name:'显示脸部与双手'}));
    expect(screen.queryByRole('checkbox',{name:/单脸手机验证/})).toBeNull();
    expect(screen.queryByLabelText('验证运行位置')).toBeNull();
    expect(
      screen
        .getByRole("checkbox", { name: /脸部关键点/ })
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(screen.getByLabelText("普通脸部跟踪")).toBeTruthy();
  });
  it("starts private and inactive, with agreed defaults and unknown person count", () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    render(<App />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
      "找回节奏",
    );
    expect(screen.getByRole("button", { name: "开启摄像头" })).toBeTruthy();
    for(const name of [/当前人数/,/离开与画面无人/,/手与脸近似重叠/,/显示实时手脸比例/])expect(screen.getByRole('checkbox',{name}).getAttribute('aria-checked')).toBe('true');
    for(const name of [/脸部关键点/,/双手手指骨架/,/身体姿态关键点/])expect(screen.getByRole('checkbox',{name}).getAttribute('aria-checked')).toBe('false');
    expect(screen.getAllByText("未知").length).toBeGreaterThan(0);
    expect(getUserMedia).not.toHaveBeenCalled();
  });
  it("keeps local use available after camera denial and requests notifications only by click", async () => {
    const getUserMedia = vi
      .fn()
      .mockRejectedValue(
        new DOMException("Permission denied", "NotAllowedError"),
      );
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    const requestPermission = vi.fn().mockResolvedValue("denied");
    vi.stubGlobal("Notification", { requestPermission, permission: "default" });
    render(<App />);
    expect(requestPermission).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /开启摄像头/ }));
    await screen.findByText(/无法启动：.*Permission denied/);
    expect(screen.getByRole("button", { name: /开启摄像头/ })).toBeTruthy();
    expect(screen.getAllByText("未知").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: /启用系统通知/ }));
    expect(await screen.findByText(/系统通知未授权/)).toBeTruthy();
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({ audio: false }),
    );
  });
  it("releases a late camera response after cancellation", async () => {
    let resolve!: (stream: MediaStream) => void;
    const getUserMedia = vi.fn(
      () =>
        new Promise<MediaStream>((r) => {
          resolve = r;
        }),
    );
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /开启摄像头/ }));
    await userEvent.click(screen.getByRole("button", { name: /取消启动/ }));
    const stop = vi.fn();
    resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream);
    await waitFor(() => expect(stop).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: /开启摄像头/ })).toBeTruthy();
  });
  it("disables nested no-face option when empty monitoring is off", async () => {
    render(<App />);
    await userEvent.click(
      screen.getByRole("checkbox", { name: /离开与画面无人/ }),
    );
    expect(
      screen
        .getByRole("checkbox", { name: /有人但未检测到脸/ })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
});
