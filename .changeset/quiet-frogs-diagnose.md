---
"@napuketto/media": patch
---

改进 ffmpeg / ffprobe 缺失时的错误可诊断性

execa 在 `reject: false` 下遇到二进制不存在时**不抛错**，而是返回
`exitCode === undefined`。旧实现只判断 `exitCode !== 0`，导致消息里只剩占位符：

- `video.ts` → `ffmpeg 转码失败: x.mp4（exit ?）`
- `audio.ts` → `ffmpeg 音频归一化失败: x.mp3（exit spawn failed）`

两条消息都没指出「ffmpeg 根本没装」，现场只能靠猜（精简容器、PATH 被裁剪、
只装了 ffmpeg 没装 ffprobe 都很常见）。

现在区分两种失败：

- **二进制缺失** → `未找到 ffmpeg（不在 PATH 中）；安装方式：apt-get install -y ffmpeg`
  （按 linux / darwin / win32 给出对应命令）
- **执行失败** → 保留退出码，并附上 stderr 尾部，便于定位真实原因

同时新增 `binaries.ts` 收敛上述判定与文案，`video.ts` / `audio.ts` 复用，
避免三处重复实现漂移。
