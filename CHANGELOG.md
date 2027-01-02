# 更新日志 / Changelog

## 1.2.0 — 2027-01-02

### 中文

- 将网页登录和会话状态集中到顶栏。点击登录按钮旁的箭头，即可管理已保存的账号密码或清除内嵌会话。点击菜单外部或按 Esc 可收起菜单。
- 精简首页，直接显示添加链接、内容信息和保存位置。下载并发设置紧接保存位置，右栏集中显示进度、队列、任务记录和未成功的项目。
- 调整经典深紫与奶白主题的卡片、按钮和提示样式，用编号和细色条区分步骤。链接出错时在输入框下显示原因，编辑链接后清除旧错误。
- 修复队列箭头裁切、窄窗口下“部分完成”徽章错位，以及等待重试时 0% 仍显示实心进度的问题。账号菜单箭头随开合立即翻转。

### English

- Moved sign-in and session status to the title bar. Use the arrow next to the sign-in button to manage saved credentials or clear the embedded session. Press Esc or click outside to close the menu.
- The home screen now opens directly to the link, content and destination controls. Concurrency settings sit below the destination. The right column groups progress, queued downloads, task history and failed items.
- Refined cards, buttons and notices in the Classic and Cream themes. Numbered steps use slim color accents. Link errors appear below the input and clear when you edit the link.
- Fixed clipped queue arrows, misaligned partial-completion badges in narrow windows and misleading progress at 0% while waiting to retry. The account arrow now flips immediately when the menu opens or closes.

## 1.1.0 — 2026-12-31

### 中文

- 拆分渲染进程为独立模块（外壳与主题、账户与凭据、资源解析、下载控制、任务队列、失败重试），精简明星页视频折叠栏结构与样式，并移除不可达的窄屏样式和二次进度合帧逻辑。
- 移除独立的 `utilityProcess` 下载工作进程桥接层，改由主进程直接异步管理 `yt-dlp` 子进程并保留 150ms 进度节流与 Windows 进程树终止机制。
- 清理登录表单、会话重置、凭据存储、任务调度、发布时间写入及中文标题提取中的过度防御代码与死分支，统一任务错误格式与快照缓存上限，保留全部安全边界与加密机制。

### English

- Split the renderer into focused modules (shell & theme, auth & credentials, resource parsing, download controls, queue/history, and failed retries), refined the performer video disclosure layout, and removed unreachable narrow-viewport CSS and redundant animation-frame progress batching.
- Removed the separate `utilityProcess` download worker bridge so the main process directly manages `yt-dlp` child processes asynchronously while keeping 150ms progress throttling and Windows process-tree termination.
- Cleaned up over-defensive logic and dead branches across login form handling, session reset, credential storage, task scheduling, publication-time stamping, and Chinese title lookup, unified task error objects and snapshot caching, and preserved all security boundaries and local encryption.

## 1.0.3 — 2026-12-15

### 中文

- 内嵌登录窗口改用 Chromium 默认的页面跳转、重定向和弹窗行为，移除会阻止第三方验证码加载的网址白名单。
- 新增“浏览”菜单，支持后退、前进、刷新和返回登录首页。登录后可自行关闭窗口，解析和下载仍共用已保存的网站会话。
- 停止自动展开账户菜单和自动填入密码。已保存的密码仍可从“账号密码”菜单手动填入。

### English

- Restored Chromium's default navigation, redirects, and popups in the embedded browser. Removed the URL allowlist that could block third-party verification frames.
- Added a browsing menu with Back, Forward, Refresh, and Return to Sign In. Close the window when ready. Parsing and downloads still share the saved session.
- The browser no longer opens account menus or fills passwords automatically. Saved credentials remain available from the account menu.

## 1.0.2 — 2026-12-14

### 中文

- 清理主进程、下载任务与工具模块中的过度防御性代码、冗余注释及过时的 `DESIGN.md` 文档，保持代码与当前实现一致。
- 移除仅面向 macOS / Linux 的非 Windows 兼容分支，以及 0.9.7 之前的无 PID 临时目录清理兜底逻辑，使代码聚焦于 Windows 桌面端运行环境。

### English

- Cleaned up over-defensive engineering, redundant comments, and the obsolete `DESIGN.md` document across main, download, and utility modules.
- Removed non-Windows (macOS / Linux) compatibility shims and the legacy pre-0.9.7 PID-less temp-directory cleanup fallback to keep the codebase focused on Windows desktop.

## 1.0.1 — 2026-12-02

### 中文

- 优化 Windows 便携版（`portable.exe`）打包解包方式并裁剪无用 Chromium 语言包（保留 `zh-CN` 与 `en-US`），显著缩短便携版冷启动时间，同时减小安装版体积。
- 优化内嵌登录浏览器响应速度：自动填充与登录态检测提前至 `dom-ready` 启动，展开账户菜单后 300ms 快速复检并自动关窗，减少全页布局回流，补充窗口标题加载提示并缩短手动关窗兜底等待。

### English

- Switched the Windows portable package (`portable.exe`) to streaming extraction and trimmed unused Chromium locales (`zh-CN` and `en-US` only), substantially speeding up portable cold start while shrinking the installer.
- Sped up the embedded login browser by starting autofill and login-state checks on `dom-ready`, rechecking 300ms after expanding the account menu, avoiding full-page layout reflows, showing loading status in the window title, and shortening the manual close fallback timeout.

## 1.0.0 — 2026-12-02

### 中文

- 顶栏新增「奶白主题」开关，可在经典深紫与奶白淡彩磁贴之间切换。应用会在本机记住选择，下次打开时恢复。
- 明星视频列表只显示标题，悬停可查看网址，展开或收起时都保留已选数量。工作流说明、下载状态与任务明细调整为 12px，并行下载行与进度文字对齐。
- 网址错误提示保留输入框边线，清除按钮不再遮挡错误下划线。窄屏顶栏统一为单条分隔线。
- 调整工作区磁贴、提示和按钮的配色，提高文字对比度，并让禁用操作和已确认的登录状态更容易辨认。
- 滚动工作区时，窗口控件固定在顶栏。宽屏布局限制内容宽度，窄屏和高倍缩放下调整标题与目录按钮。Windows 对比度主题下保留磁贴边界、控件和状态标记。
- 通知横跨工作区，并用图标标明结果。解析失败的网址和不可用的保存目录会就地标记。账户卡新增登录入口，并区分清除会话、删除密码和辅助操作。
- 进度卡区分等待重试、部分完成与下载失败。取消按钮位于等待队列上方。任务历史显示状态徽标和分项进度，重复的错误原因只展示一次。
- 明星视频和失败重试列表采用直角复选框。“未成功的项目”区分已排队项目，突出重新下载按钮。批次仅剩一项时移除全选。若焦点原在全选上，会转移至可用条目或进度状态。

### English

- Added a Cream theme toggle to the title bar. Switch between the classic deep-purple tiles and a warm, light palette. The app remembers the choice on this device.
- Performer rows show titles with URLs available on hover. The selected count stays visible when the list expands or collapses. Workflow hints, download status and task details now use 12px text, and active download rows align with progress text.
- Invalid URLs retain the input outline, and the clear button leaves the error underline visible. Narrow title bars use a single divider.
- Updated tile, notice and button colors to improve text contrast and distinguish disabled actions and verified sign-in status.
- Window controls stay in the header as the workspace scrolls. Wide windows cap the content width, while headings and folder controls adapt to narrow or zoomed views. Tiles, controls and status markers remain visible in Windows contrast themes.
- Notices span the workspace and include status icons. Parse errors mark the URL field, and rejected download paths mark the destination. The account tile now has its own sign-in button and distinguishes clearing the session or deleting a password from other actions.
- The progress tile distinguishes retries, partial completion and failure. Cancel stays above the waiting queue. Task history shows status badges and per-item progress, with matching error messages shown once.
- Performer selection and failed downloads use square checkboxes. The failed-items list marks queued retries and highlights the retry button. When only one item remains, Select all disappears. If it had keyboard focus, focus moves to an available item or the progress status.

## 0.9.8 — 2026-12-01

### 中文

- 连续解析多个链接时，即使较早的请求最后才完成，点击“开始下载”或“加入下载队列”也能使用界面当前显示的结果。
- 失败批次达到保留上限时，“未成功的项目”会正确保留最近重试过的批次，并移除已无法重试的批次。正在排队重试的项目会保留到重试结束。
- Windows 保存路径过长、无法为视频标题留足空间时，应用会在任务入队前提示选择较短的目录。
- 片单中有部分视频不可用时，解析卡会显示网站标注数量和实际可下载数量，例如“标注 38 条，可下载 37 条”。可直接下载其余条目。

### English

- When several links are parsed in quick succession, starting or queuing a download uses the result on screen, even if an earlier request finishes last.
- When the failed-batch list reaches its limit, it keeps recently retried batches and removes batches that can no longer be retried. Items queued for another attempt stay in the list until the retry finishes.
- If a Windows download path leaves too little room for the video title, the app asks for a shorter folder before adding the task to the queue.
- For playlists with unavailable videos, the preview shows both the site's count and the number available to download (for example, 38 listed and 37 available). You can download the available videos directly.

## 0.9.7 — 2026-11-28

### 中文

- 将登录窗口、IPC、站点请求、原子写入和 `yt-dlp` 协议拆为独立模块。修复应用退出时的死锁和主窗口关闭联动问题，清理残留的临时 Cookie 目录。打包版强制校验内置工具。
- 登录窗口的导航防护覆盖重定向和子帧，默认会话也启用防护。`fetchSitePage` 在每次跳转时校验域名，并限制响应大小。修复凭据并发读写及保存与删除冲突、DOM Clobbering 和自动填充无效轮询。支持繁体中文登录状态识别和 `cn.pornhub.com`。
- 修复 Windows 输出路径的大小写和 `\\?\` 前缀处理，按完整路径为文件名预留长度，并加强目录联接点（Junction）防护。并发下载各用独立的 Cookie 副本，取消时避免管道挂起，遇到不可重试的错误直接结束。片单标题支持实体解码，个别条目失效时仍可解析其余条目。
- 收紧解析时的首屏间距，使主下载按钮完整可见。提高禁用控件对比度，小字号至少为 11px。长保存路径可完整换行并支持悬停提示。任务取消后隐藏取消按钮、淡化进度条并播报取消状态。修复记录卡片对齐、摘要换行和键盘焦点恢复。
- 语法检查动态覆盖全部脚本，新增 TypeScript `// @ts-check` 增量校验。渲染测试共用夹具，移除截取源码片段的测试。加固 `fetch-tools.ps1`，新增 Windows CI 工作流。

### English

- Split the login window, IPC, site requests, atomic file writes, and the `yt-dlp` protocol into separate modules. Fixed a deadlock on exit and a problem closing windows along with the main window. The app cleans up leftover temporary cookie folders, and packaged builds always verify their bundled tools.
- Extended login-window navigation checks to redirects and subframes, and enabled navigation checks for the default session. `fetchSitePage` validates the domain on every redirect and limits the response size. Fixed races between credential reads, writes, and deletions, DOM clobbering, and needless autofill polling. Added support for detecting login status in Traditional Chinese and for `cn.pornhub.com`.
- Fixed case handling and `\\?\` prefixes in Windows output paths, calculated the space available for filenames from the full path, and strengthened directory junction checks. Concurrent downloads use separate cookie copies. Cancellation no longer hangs on pipes, and non-retryable errors end the item immediately. Playlist titles now decode HTML entities, and parsing can continue when individual entries are unavailable.
- Reduced spacing in the initial parsing view to keep the main download button fully visible. Increased contrast for disabled controls and set a minimum font size of 11 px. Long save paths wrap and can be read on hover. After cancellation, the app hides the cancel button, dims the progress bar, and announces the status. Fixed alignment in task history cards, summary text wrapping, and keyboard focus restoration.
- Syntax checks now automatically cover all scripts. Added incremental TypeScript checks for modules using `// @ts-check`. Renderer tests share fixtures, and tests that extracted snippets from source files were removed. Hardened `fetch-tools.ps1` and added a Windows CI workflow.

## 0.9.6 — 2026-11-23

### 中文

- 修复顶栏窗口按钮的图标对齐。最小化、最大化／还原和关闭图标在按钮内居中，悬停或按下时尺寸保持稳定。
- 窄屏下，账户操作移到顶栏第二行，窗口按钮保持在右上角。滚动定位会为两行顶栏留出空间。

### English

- Centered the minimize, maximize/restore, and close icons in their title-bar buttons. Their size stays consistent when hovered or pressed.
- On narrow windows, account actions move to a second title-bar row while window controls stay at the top right. Scrolling to a section leaves room for both rows.

## 0.9.5 — 2026-11-23

### 中文

- 明星和模特页支持部分下载。解析后默认全选，可逐条勾选或统一切换，折叠列表时仍能看到已选数量。开始下载或加入队列时仅提交选中的视频。
- 等待队列和“下载任务”可展开查看每条视频的状态，以及可用的进度、速率、预计剩余时间和错误。等待重试时显示尝试次数，最终失败的项目可从“未成功的项目”中选中并重新加入队列。任务明细保留至本次应用退出。
- 加宽右侧的网页登录和下载进度区域，将下载任务和未成功项目移到主界面下方。长标题、路径和错误可以换行。窗口控件、目录、下载和展开等界面图标采用 Fluent System Icons。
- 主工作区首帧就绪后直接显示，无需等待启动动画结束。下载及元数据提取所需的工具进程由按需启动的后台进程管理，连续进度更新合并后再发送给界面。

### English

- Added video selection for performer and model pages. All videos are selected after parsing. You can toggle individual videos or the entire list, and the selection count stays visible when the list is collapsed. Starting or queuing a download submits only the selected videos.
- Expand a waiting task or an entry in the task history to see each video's status, progress, speed, time remaining, and error when available. Pending retries show the attempt number. Videos that still fail can be selected and queued again from the failed-items list. Task details remain available until the app exits.
- Widened the web login and download progress panels on the right and moved download tasks and failed items below the main workspace. Long titles, paths, and errors wrap. Window controls, folder selection, downloads, and expand buttons now use Fluent System Icons.
- The workspace appears as soon as its first frame is ready, without waiting for the startup animation to finish. A background process starts on demand to manage the tools used for downloads and metadata extraction. Consecutive progress updates are combined before reaching the UI.

## 0.9.4 — 2026-11-18

### 中文

- 解析、选择目录和弹窗中的保留按钮统一使用浅色控件样式；键盘焦点和禁用状态在各个区域保持一致。主区和侧栏卡片共用标题、间距和空态样式。
- 下载进度与等待队列统一了行样式。长标题和目录路径以省略号显示，失败原因保留多行。移除等待项沿用取消和重试按钮的描边，并保留紧凑尺寸。
- 首次在 GitHub 发布 Windows x64 安装版、便携版和 SHA-256 校验清单。源码仓库的 `.gitignore` 排除了构建产物、本机下载数据和凭据文件。

### English

- Applied the same light style to the parse and folder selection buttons and the buttons for keeping data in confirmation dialogs. Keyboard focus and disabled states are consistent across the interface. Main and sidebar cards share heading styles, spacing, and empty states.
- Aligned row styles across download progress and the waiting queue. Long titles and folder paths are truncated with an ellipsis, while failure reasons can span several lines. The compact button for removing a waiting item uses the same outline as cancel and retry.
- Published the first Windows x64 installer, portable executable, and SHA-256 checksum manifest on GitHub. The repository's `.gitignore` excludes build artifacts, local download data, and credential files.

## 0.9.3 — 2026-11-12

### 中文

- 修复清除内嵌会话和删除已保存账号密码的确认弹窗，避免再次打开后按 Esc 意外执行上一次确认的操作。
- 登录窗口关闭后同步主界面按钮状态。保存账号密码失败时，区分系统加密失败和本机写入失败。
- 下载任务使用当前解析结果。修复上一任务的取消回执影响下一任务进度的问题，队列更新时保留等待项上的键盘焦点。
- 调整单视频的分片并发时保留片单和主页的视频并发偏好。批量结果统一展示成功数、失败数和失败原因。
- 统一取消和重试按钮样式，恢复下载按钮的按压反馈，改善解析提示与通知关闭按钮焦点的对比度，并减少进度区重复文案。
- 拆分资源解析与下载任务调度，统一并发选项的定义，合并重复测试。

### English

- Fixed the confirmation dialogs for clearing the embedded session and deleting saved credentials. Pressing Esc after reopening a dialog could previously repeat the last confirmed action.
- The main window updates its buttons when the login window closes. Errors when saving credentials distinguish a system encryption failure from a local write failure.
- Download tasks use the current parse result. Fixed a late cancellation acknowledgement from one task affecting the next task's progress. Queue updates preserve keyboard focus on waiting items.
- Changing fragment concurrency for a single video preserves the video concurrency preference for playlists and profile pages. Batch results consistently show success and failure counts and the reasons for failures.
- Unified cancel and retry button styles and restored feedback when pressing the download button. Improved contrast for parsing hints and the notification close button's focus indicator, and removed repeated text from the progress panel.
- Separated resource parsing from download scheduling, centralized concurrency options, and consolidated duplicate tests.

## 0.9.2 — 2026-10-28

### 中文

- 应用图标更新为选定的粉色播放图标，同步窗口、任务栏和发行程序图标。
- 更新 yt-dlp 至 2026.10.26、FFmpeg 至 2026-10-27 的 BtbN 构建。
- 更新 Electron、electron-builder 和语言服务器，并修复 undici 安全问题；TypeScript 保留兼容现有语言服务的 6.0.3。
- 更新版本号并构建 Windows 安装版和 portable 单文件发行包。

### English

- Applied the selected pink play icon to the app window, taskbar, and release executables.
- Updated yt-dlp to 2026.10.26 and FFmpeg to the BtbN build dated 2026-10-27.
- Updated Electron, electron-builder, and the language server, and fixed a security issue in undici. Kept TypeScript at 6.0.3 for compatibility with the existing language service.
- Bumped the version and built the Windows installer and single-file portable executable.

## 0.9.1 — 2026-10-13

### 中文

- 移除主界面账号密码保存状态及操作说明，保留保存、填入与删除功能。
- 下载进度与网页登录区域的图标和标题同行显示，与左侧布局保持一致，减少留白。
- 更新版本号并构建 Windows 安装版和 portable 单文件发行包。

### English

- Removed the credential save status and instructions from the main window. You can still save, fill, and delete credentials.
- Placed the icons next to the headings for download progress and web login to match the layout on the left and reduce empty space.
- Bumped the version and built the Windows installer and single-file portable executable.

## 0.9.0 — 2026-10-13

### 中文

- 单视频和批量下载优先采用网站提供的简体中文标题，无简体时使用繁体中文，均无可用翻译时回退上传者原标题。
- 下载文件名、进度显示与嵌入标题元数据统一使用选中的标题；翻译页面无法读取时保留下载能力。
- 更新版本号并构建 Windows 安装版和 portable 单文件发行包。

### English

- Single and batch downloads prefer the site's Simplified Chinese title, followed by Traditional Chinese. If neither translation is available, they use the uploader's original title.
- Filenames, progress displays, and embedded title metadata all use the selected title. Downloads can continue if the translated page cannot be read.
- Bumped the version and built the Windows installer and single-file portable executable.

## 0.8.7 — 2026-10-08

### 中文

- 并行下载时固定显示整体下载标题和状态，避免详情在任务之间跳动；每条视频仍分别显示速度和预计剩余时间。
- 下载队列可展开查看任务，并可移除尚未开始的等待任务。
- 更新应用图标。

### English

- Kept the overall download title and status steady during parallel downloads so the details no longer jump between tasks. Each video still shows its own speed and estimated time remaining.
- The download queue can be expanded to inspect tasks and remove ones that have not started.
- Updated the app icon.

## 0.8.2 — 2026-10-02

### 中文

- 更新版本号并重新构建 Windows portable 单文件发行包。

### English

- Bumped the version and rebuilt the single-file portable executable for Windows.

## 0.8.0 — 2026-10-02

### 中文

- 更新版本号并重新构建 Windows portable 单文件发行包。

### English

- Bumped the version and rebuilt the single-file portable executable for Windows.

## 0.7.0 — 2026-09-25

### 中文

- 下载过程中可继续解析其他链接并加入下载队列；不同链接的任务依次开始，前一任务完成、失败或取消后自动接续下一任务，并显示等待数量。
- 下载进度区会列出当前并发下载的视频，分别显示下载速度和预计剩余时间。
- 改进片单分页解析：按页面声明的视频数量抓取后续分页，去重并核对总数；分页信息无效或内容缺失时明确报错，避免遗漏视频。

### English

- Added the ability to parse and queue more links during a download. Tasks for different links start in order after the preceding task finishes, fails, or is canceled. The app shows how many tasks are waiting.
- The progress panel lists videos downloading concurrently, with a separate speed and estimated time remaining for each one.
- Playlist parsing now fetches subsequent pages according to the site's stated video count, removes duplicates, and checks the total. Invalid pagination or missing content produces an explicit error so videos are not silently omitted.

## 0.6.0 — 2026-09-25

### 中文

- 新增下载并发设置：可选择顺序或 4 片并发（仅对分片格式生效）；片单与主页可选择顺序或同时下载 2 条视频。设置会保存在本机。
- 批量下载支持并发任务、失败项移至队尾重试（每条最多 3 次），并显示总进度、当前条目及成功与失败数量。
- 下载目录默认使用系统“下载”文件夹，可自行选择并记住位置；原目录失效时自动回退。
- 改进内嵌网页登录状态提示：区分已确认登录、最近确认登录、会话已保存与未登录，避免仅凭 Cookie 误判。
- 更新主界面与窗口控件，完善下载状态和错误提示。
- 提供 Windows portable 单文件发行包，内含经过校验的 yt-dlp 与 ffmpeg。

### English

- Added concurrency settings for downloading fragments sequentially or four at a time on fragmented formats. Playlists and profile pages can download one or two videos at a time. Preferences are saved locally.
- Batch downloads support concurrent tasks and move failed items to the back of the queue for up to three attempts per video. The app shows overall progress, the current item, and success and failure counts.
- The system Downloads folder is the default save location. The app remembers a folder you choose and falls back to the default if that folder becomes unavailable.
- The embedded login status distinguishes a confirmed login, a recently confirmed login, a saved session, and a signed-out state. Cookies alone no longer indicate that a user is signed in.
- Updated the main interface and window controls and improved download status and error messages.
- Provided a single-file portable executable for Windows with verified copies of yt-dlp and FFmpeg.

## 0.1.0 — 2026-09-24

### 中文

- 首个独立版本：支持单视频、片单和色情明星／模特主页解析与下载。
- 使用独立的内嵌网页登录会话，并支持选择画质、跳过已有文件及取消任务。

### English

- The first standalone release could parse and download individual videos, playlists, and videos from performer and model profiles.
- Added a dedicated embedded web login session, quality selection, skipping existing files, and task cancellation.
