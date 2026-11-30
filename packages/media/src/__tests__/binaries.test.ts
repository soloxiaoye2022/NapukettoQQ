/**
 * 外部二进制缺失的诊断测试
 *
 * 背景：execa 在 `reject: false` 下遇到二进制不存在时**不抛错**，而是返回
 * `exitCode === undefined`。旧实现只判断 `exitCode !== 0`，于是：
 * - video.ts 报 `exit ?`
 * - audio.ts 报 `exit spawn failed`
 * 两条消息都没指出「ffmpeg 根本没装」，现场只能猜。
 *
 * 本测试锁定：二进制缺失时消息必须含二进制名与安装提示，且不得出现占位符。
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodePcmToSilk } from "../audio.js";
import { installHint, isBinaryMissing, missingBinaryMessage, tailStderr } from "../binaries.js";
import { extractVideoFrame, getVideoInfo, transcodeVideo } from "../video.js";

const { execaMock } = vi.hoisted(() => ({ execaMock: vi.fn() }));
vi.mock("execa", () => ({ execa: execaMock }));

/** 模拟 execa 在二进制缺失时的返回：不抛错，exitCode 为 undefined。 */
function missingBinaryResult(): { exitCode: undefined; stderr: string; stdout: string } {
    return { exitCode: undefined, stderr: "", stdout: "" };
}

let dir: string;

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "napuketto-binaries-"));
    execaMock.mockReset();
});

afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
});

describe("binaries: 基础判定", () => {
    it("exitCode 为 undefined 判定为二进制缺失", () => {
        expect(isBinaryMissing(undefined)).toBe(true);
        expect(isBinaryMissing(0)).toBe(false);
        expect(isBinaryMissing(1)).toBe(false);
    });

    it("missingBinaryMessage 含二进制名与安装命令", () => {
        const msg = missingBinaryMessage("ffmpeg", "linux");
        expect(msg).toContain("ffmpeg");
        expect(msg).toContain("apt-get install -y ffmpeg");
        // 不得把占位符暴露给用户
        expect(msg).not.toContain("?");
    });

    it("各平台给出对应安装提示", () => {
        expect(installHint("ffmpeg", "linux")).toContain("apt-get");
        expect(installHint("ffmpeg", "darwin")).toContain("brew");
        expect(installHint("ffmpeg", "win32")).toContain("winget");
    });

    it("未登记二进制回落通用提示", () => {
        expect(installHint("magick", "linux")).toBe("请确认该命令已安装且位于 PATH 中");
    });

    it("tailStderr 压平空白并截断超长内容", () => {
        expect(tailStderr("  a\n\nb  ")).toBe("a b");
        expect(tailStderr(undefined)).toBe("");
        expect(tailStderr("")).toBe("");
        const long = "x".repeat(500);
        const out = tailStderr(long, 100);
        expect(out.startsWith("…")).toBe(true);
        expect(out.length).toBeLessThanOrEqual(101);
    });
});

describe("video: 二进制缺失时消息可诊断", () => {
    it("transcodeVideo 在 ffmpeg 缺失时提示安装方式", async () => {
        execaMock.mockResolvedValue(missingBinaryResult());
        const input = join(dir, "in.mkv");
        await expect(transcodeVideo(input)).rejects.toThrow(/未找到 ffmpeg/);
        await expect(transcodeVideo(input)).rejects.toThrow(/apt-get install/);
        await expect(transcodeVideo(input)).rejects.not.toThrow(/exit \?/);
    });

    it("extractVideoFrame 在 ffmpeg 缺失时提示安装方式", async () => {
        execaMock.mockResolvedValue(missingBinaryResult());
        const input = join(dir, "in.mp4");
        await expect(extractVideoFrame(input, join(dir, "out.png"))).rejects.toThrow(
            /未找到 ffmpeg/,
        );
    });

    it("getVideoInfo 在 ffprobe 缺失时提示安装方式", async () => {
        execaMock.mockResolvedValue(missingBinaryResult());
        await expect(getVideoInfo(join(dir, "in.mp4"))).rejects.toThrow(/未找到 ffprobe/);
    });

    it("ffmpeg 存在但退出非 0 时保留退出码与 stderr", async () => {
        execaMock.mockResolvedValue({
            exitCode: 1,
            stderr: "Invalid data found when processing input\n",
            stdout: "",
        });
        const input = join(dir, "bad.mp4");
        await expect(transcodeVideo(input)).rejects.toThrow(/exit 1/);
        await expect(transcodeVideo(input)).rejects.toThrow(/Invalid data found/);
    });
});

describe("audio: 二进制缺失时消息可诊断", () => {
    it("encodePcmToSilk 在 ffmpeg 缺失时提示安装方式", async () => {
        // 非 wav、未给采样率 → 走 ffmpeg 归一化分支
        const { writeFileSync } = await import("node:fs");
        const input = join(dir, "in.mp3");
        writeFileSync(input, Buffer.from("not a wav"));
        execaMock.mockResolvedValue(missingBinaryResult());
        await expect(encodePcmToSilk(input)).rejects.toThrow(/未找到 ffmpeg/);
        await expect(encodePcmToSilk(input)).rejects.not.toThrow(/spawn failed/);
    });
});
