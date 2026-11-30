/**
 * 外部二进制探测（ffmpeg / ffprobe）
 *
 * execa 在 `reject: false` 下遇到「命令不存在」不会抛错，而是返回
 * `exitCode === undefined`。调用方若只看 `exitCode !== 0`，只能得到
 * `exit ?` 这类无信息量的消息，看不出真正原因是「依赖没装」——
 * 现场排查成本极高（常见于精简容器、PATH 被裁剪、只装了 ffmpeg 没装 ffprobe）。
 *
 * 这里把两种失败拆开：
 * - 二进制缺失 → 明确提示安装方式
 * - 二进制存在但执行失败 → 保留退出码，附带 stderr 尾部
 */

/** 各二进制的安装提示（按平台给出可复制命令）。 */
const INSTALL_HINTS: Record<string, { linux: string; darwin: string; win32: string }> = {
    ffmpeg: {
        linux: "apt-get install -y ffmpeg",
        darwin: "brew install ffmpeg",
        win32: "winget install Gyan.FFmpeg",
    },
    ffprobe: {
        linux: "apt-get install -y ffmpeg",
        darwin: "brew install ffmpeg",
        win32: "winget install Gyan.FFmpeg",
    },
};

/** 未登记的二进制的兜底提示。 */
const GENERIC_HINT = "请确认该命令已安装且位于 PATH 中";

/** 安装提示（未知平台 / 未登记二进制回落通用文案）。 */
export function installHint(binary: string, platform: NodeJS.Platform = process.platform): string {
    const entry = INSTALL_HINTS[binary];
    if (entry === undefined) {
        return GENERIC_HINT;
    }
    if (platform === "linux") {
        return entry.linux;
    }
    if (platform === "darwin") {
        return entry.darwin;
    }
    if (platform === "win32") {
        return entry.win32;
    }
    return GENERIC_HINT;
}

/** 二进制缺失的错误消息（含安装提示）。 */
export function missingBinaryMessage(binary: string, platform?: NodeJS.Platform): string {
    return `未找到 ${binary}（不在 PATH 中）；安装方式：${installHint(binary, platform)}`;
}

/** stderr 末尾片段（去掉换行，过长截断），用于拼接可诊断消息。 */
export function tailStderr(stderr: string | undefined, limit = 200): string {
    if (stderr === undefined) {
        return "";
    }
    const trimmed = stderr.trim();
    if (trimmed === "") {
        return "";
    }
    const oneLine = trimmed.replaceAll(/\s+/g, " ");
    return oneLine.length > limit ? `…${oneLine.slice(-limit)}` : oneLine;
}

/**
 * 判断 execa 结果是否代表「二进制不存在」。
 *
 * execa 在 spawn 失败时把 `exitCode` 置为 undefined（不抛错），
 * 因此 `exitCode === undefined` 即可判定二进制缺失。
 */
export function isBinaryMissing(exitCode: number | undefined): boolean {
    return exitCode === undefined;
}
