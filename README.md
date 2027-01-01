# PadBridge

![PadBridge，Android 与 Windows 之间的 Codex 会话接续](docs/cover.png)

**在 Android 平板上打开 Windows 电脑里的 Codex 项目，继续同一条对话。** 电脑负责运行任务，平板负责看进度、补充要求、回答普通问题和预览结果。个人开发的非官方客户端，需要自己的 Codex 环境。

[切换三个界面场景](https://huangzhenyang.cn/#padbridge) · [工程拆解](docs/engineering.md) · [安装](#安装) · [可选功能与边界](docs/setup.md) · [MIT](LICENSE)

## 外观与配色

在右上角菜单打开「外观与配色」，点选后立即生效，选择保存在本机。共 12 套配色，其中[雪霁](docs/theme-hit.png)和[星轨](docs/theme-orbit.png)参考[哈工大视觉规范](https://zri.hit.edu.cn/_upload/article/files/98/51/0533957a4593ace7556731065e61/375a362f-fbc3-4fc2-ba9e-2a62ab40d890.pdf#page=14)的标准蓝。雪霁用雪花发送，星轨用卫星发送，停止键仍为方形。公开版不含校徽。[GitHub 链接示例](docs/github-link.png)使用随主题变色的图标，普通链接保留下划线。以下为浏览器渲染的演示数据，主题由个人设计。

[![十二套界面配色](docs/themes.png)](docs/themes.png)

## 任务写到一半，想起漏了一个条件

假设电脑正在给骑行记录加筛选器。你已经离开座位，突然想起还要「只看有照片的路线」。在平板打开原来的会话，输入这句话。接下来要看哪个进程正在执行任务。

| 任务状态 | 发出去之后 |
| --- | --- |
| 平板启动，桥接仍持有执行进程 | 用 `turn/steer` 和原轮次 ID 追加要求。真机测试中，等待期间改了代号，最终回复使用新代号，电脑回读两次输入属于同一轮。 |
| 桌面持有，独立连接无法插话 | 重新核对目录和轮次，明确拒绝后才尝试原会话队列。文字与图片入队已验证，桌面自动消费尚未验证。 |
| 上一轮中断 | 核实会话没有活动任务后可以继续发送。若点击时轮次恰好变化，保留草稿，避免发给下一轮。 |

![同轮补充筛选条件，结果在同一会话中显示](docs/tablet.png)

| 回答普通问题 | 电脑已接收排队请求 |
| --- | --- |
| [![普通问题选择卡片](docs/ask.png)](docs/ask.png) | [![浅色主题下的排队回执](docs/queue.png)](docs/queue.png) |

普通问题可以在已连接的平板上点选。可选的本地应用重启询问需要再次确认，未收到有效答案时保留桌面提问。[配置和边界](docs/setup.md#应用重启确认)

浏览器操作以一行小字显示进度。文件引用显示文件名，复制或引用助手回复时也会去掉引用标记里的电脑目录。代码示例保留原文。桌面任务的历史读取结果可能滞后，桥接会核对本轮中断记录，无法确认时提示状态未知。

回复之间的小字按段汇总命令、图片查看、搜索与工具调用。统计行不发送命令正文、工具参数或本地路径，复制对话时也会跳过。详见[统计逻辑](lab/activity-summary.mjs)和[回归测试](lab/activity-summary.test.mjs)。

以上截图使用实际客户端界面和虚构的骑行项目数据，在 Chromium 中渲染。点击小图可放大。演示页面不会连接你的电脑。

### 管理排队消息

输入框上方逐条显示由平板追加的排队消息。点击垃圾桶可撤回对应条目。桥接先在原会话复查编号，只删除仍在队列中的那条消息。已开始的任务不会被停止。重启后借助本地请求记录恢复可识别的条目，记录过期或从其他客户端提交的消息可能不显示。

## 我解决的三个问题

- **大图让任务看起来像中断了。** 一次长对话中，开始标记距离文件末尾超过 16 MiB。改成分块回溯、缓存命中位置附近的读取进度，再用 17 MiB 记录复测追加和停止。[状态判断](lab/activity.mjs) · [回归测试](lab/uploads.test.mjs)
- **发送成功和执行成功容易混淆。** 平板先显示气泡。桥接用 SQLite 唯一键拦截重复请求。遇到超时不盲目换路径重发，明确区分插话和排队。[请求账本](lab/reliability.mjs) · [插话测试](lab/steering.test.mjs)
- **电脑路径在平板上打不开。** 桥接解析 Markdown，把允许范围内的本地图片换成临时标识。正文、引用和带标题的图片链接共用预览器，列表按需加载，点开才取大图。[图片解析](lab/gallery.mjs) · [平板渲染](lab/ui/extras.js)

## 安装

适用于自用、可信任的 Windows 电脑和 Android 平板。先在电脑 Codex 登录，打开一个非敏感测试项目并创建一条对话。需要桌面项目数据与 `codex app-server` 的实验接口。不同桌面版本可能不兼容。

1. 准备 Git、PowerShell 7、Node.js 22.19+、JDK 17、Android SDK Platform 35、Build Tools 35.0.0 和 Platform Tools。设置 `ANDROID_HOME`，把 JDK 的 bin、SDK 的 platform-tools 和支持 stdio app-server 的 `codex.exe` 加到 PATH。
2. 仅在自己的设备开启 USB 调试，用数据线连接，并在平板确认电脑。运行下面命令。

```powershell
git clone https://github.com/pythonwalden/padbridge.git
cd padbridge
npm ci
npm test
adb devices
$serial = Read-Host '输入上面状态为 device 的 USB 序列号'
pwsh -NoProfile -File ./lab/build.ps1 -Serial $serial
pwsh -NoProfile -File ./start.ps1
```

3. 保持终端运行，在平板打开 **PadBridge**。先核对电脑名和项目目录，再发一条「仅回复 OK」。回到电脑打开相同会话检查记录。停止服务按 Ctrl+C。只构建不安装时省略 `-Serial`。

**请勿分享本地 APK。** 构建时生成的配对密钥会编入 APK，拿到安装包的人可能提取它。构建输出、密钥、附件和数据库保存在 `%LOCALAPPDATA%\PadBridge`，不要把该目录上传。仓库只发布源码。电脑上的项目和任务可触及真实文件，请先使用测试目录。

## 在平板模式下查看内存

平板任务运行时，左下角的小浮窗显示任务状态。点按可展开暂停、停止和返回，5 秒后自动收起。

确认无线调试已配对，选择平板作为目标，发送「查看平板内存」。如果 Codex 请求工具权限，请在平板控制条弹出的确认框核对操作。选择「允许本次」仅对当前请求生效。storage 同时读取 /proc/meminfo 和 /data 的文件系统统计。聊天中转在线不保证无线调试也可达。

## 验证与范围

打开对话时，读取较慢才显示动画。流式回复先显示头像，连续回复只标一次。输入栏的方块可中断桥接持有的任务，其他客户端独占的任务可能需要回到电脑停止。

平板控制模式遇到桌面仍持有写入权时，保留草稿，最多等待五分钟。只有会话和草稿未变化、应用在前台且确认先前没有提交时才自动续发。支持取消等待，不另建分支。

电脑和双端模式下，在「＋」菜单选择「截取电脑主屏」并确认，可单次预览已登录的 Windows 主屏。图片不会自动加入对话。请只配对可信设备，注意主屏上的私人内容。

开源快照在 Windows 上通过 **147 项自动化测试**，完成 APK 构建、签名校验和本机桥接鉴权检查。原型在小米平板 6 上验证了同一会话从平板切回电脑、同轮插话、图片引用、链接预览等交互。开源副本采用独立包名、端口及密钥，尚未在新设备完成全流程复测。测试数量不代表所有桌面版本和网络环境。

连接中断时，平板先查询消息回执，按电脑确认的偏移量续传附件。新回复按原文顺序逐字显示，图片、代码块和后续段落依次出现。任务进行时，只有本轮最新的操作摘要与「正在思考」使用扫光提示，即使摘要写着「已运行」也会显示。[断线恢复的边界](docs/engineering.md#跨通道恢复)。

未配置无线时默认使用 USB。完成配对和密钥配置后，自动模式依次尝试 USB、无线 ADB 局域网、经典蓝牙 RFCOMM 和加密中转。可选「仅直连」。[直连配置和实测](docs/setup.md#附近直连)。公网中转、无线设备控制、辅助归组均需单独配置。后台通知受系统省电影响。模型调用使用电脑账户额度，启用辅助归组也可能产生额外请求。没有内置云服务、账号或共享额度。

用 `npm test` 运行全套测试。[规模与并发回归](lab/scale.test.mjs)使用合成数据，覆盖万轮翻页、跨项目归组、断线重读、重复提交和过期停止请求。[实测条件与结果](docs/engineering.md#规模与并发测试)

## 代码地图

| 目录 | 职责 |
| --- | --- |
| [lab/server.mjs](lab/server.mjs) | 会话状态、项目检查、消息路由与任务生命周期 |
| [lab/Lab.java](lab/Lab.java) · [lab/ui](lab/ui) | Android 外壳、文件选择、通知、WebView 与主题 |
| [lab/network.mjs](lab/network.mjs) · [lab/Transport.java](lab/Transport.java) | USB、局域网、蓝牙与可选加密中转 |
| [lab/control.mjs](lab/control.mjs) · [lab/ControlBar.java](lab/ControlBar.java) | 受限设备操作、暂停、停止与确认 |
| [research](research) | 目录浏览模块和早期状态同步实验，实验代码并非全部在运行时使用 |

本项目原创代码采用 MIT 许可。随附的 [Marked](lab/ui/vendor/marked-license.md) 与 [DOMPurify](lab/ui/vendor/purify-license.txt) 保留各自许可。Codex、Android 等名称仅用于标明兼容环境。
