# Goals · Paseo 持续目标

[English](README.md) · 简体中文

![Goals · 让智能体持续推进目标](images/zh-CN/cover.png)

把要达成的结果告诉智能体，Goals 会在每轮结束后提醒它继续推进。一次性任务可以限制续跑次数，周期性任务可以按计划启动新的智能体。

```text
/goal --max=5 修复离线阅读问题，补充回归测试并运行测试
```

智能体收到指令后立即开始工作。如果第一轮结束时任务还没完成，Goals 最多再提醒它继续五次。打开侧栏的「目标」，可以查看各个智能体的进度、暂停目标，或回到对应对话。

![进行中、已暂停和已完成的目标，以及对话中的状态卡片](images/zh-CN/goals.png)

查看原图 [进行中的目标](images/zh-CN/composer-card.png) · [完成卡片](images/zh-CN/terminal-card.png)

## 安装

需要 **Paseo 0.20.3 或更高版本**，并配置好可用的智能体。在目标主机的 Paseo 设置中启用插件。插件代码能访问主机资源，启用前请确认来源可信。

在运行 Paseo 守护进程的主机上，进入本地仓库根目录后执行以下命令。

```sh
bun install --frozen-lockfile
bun run typecheck
paseo plugin install "$PWD"
paseo plugin ls goals
```

看到 `running` 即表示加载成功。如果已经从当前目录安装，修改源码后执行 `paseo plugin reload goals` 即可。

## 管理目标

在智能体的输入框里使用下列命令。每个智能体只保留一个目标，新目标会替换旧目标并重置计数。

| 命令 | 作用 |
| --- | --- |
| `/goal 为阅读器添加键盘快捷键` | 使用默认续跑上限开始任务。 |
| `/goal --max=3 测试键盘导航` | 首次请求后最多自动续跑三次。 |
| `/goal` 或 `/goal status` | 打开当前主机的目标列表。 |
| `/goal pause` | 保留目标，暂停后续提醒。 |
| `/goal resume` | 立即发送一次继续指令。如果已经用完续跑次数，计数将重置。 |
| `/goal clear` | 清除当前目标。`stop`、`off`、`cancel` 都是 `clear` 的别名。 |

**默认不限续跑次数。** 可以在插件设置里修改默认上限，也可以为单个目标指定 `--max`。`0` 表示不限次数。暂停或清除目标不会中断正在执行的这一轮。

智能体完成任务时调用 `complete_goal`，无法继续时调用 `block_goal` 并说明原因。结果会显示在对话卡片中，插件也会请求 Paseo 发送通知。用完续跑次数后，目标会标记为受阻。取消当前轮次、连续三轮失败或续跑指令发送失败都会暂停目标。

## 创建定时任务

守护进程需要能在 `PATH` 中找到 `paseo` 命令。每次触发计划都会启动新的智能体。暂停或清除对话目标，定时计划仍会继续执行。

```text
/goal --every 30m --max-runs 6 检查最新构建是否出现新错误
/goal --cron "0 9 * * 1-5" --timezone Asia/Shanghai 汇总昨天的代码变更
```

`--every` 和 `--cron` 二选一。间隔要能转换成 cron 步长，例如 `20m`、`30m`、`2h`、`1d`。五段式 cron 表达式需要用英文双引号包住。`--max-runs` 限制计划执行次数，`--max` 限制单个目标的续跑次数。其他可选参数包括 `--name`、`--provider`、`--mode`、`--cwd`、`--expires-in`。

运行 `paseo schedule ls` 找到计划 ID，再用 `paseo schedule pause <id>` 暂停计划，或用 `paseo schedule delete <id>` 删除计划。

## 显示与隐私

在插件设置里，可以选择输入框胶囊、对话底部卡片或固定卡片。原生移动端会把固定卡片显示在对话末尾。你也可以通过附件选择器，把一个目标的当前进度提供给另一个智能体。

<details>
<summary>查看显示与续跑设置</summary>

![Goals 中文设置](images/zh-CN/settings.png)

</details>

Goals 会读取智能体标题和最近的对话输出。目标、智能体标识、进度和状态默认保存在守护进程所在主机的 `~/.paseo/plugin-state/goals.json`，可以通过 `GOALS_STATE_FILE` 更改位置。目标内容、续跑指令和工具结果可能发送给你配置的模型服务。即使界面隐藏了续跑消息，后续轮次仍会消耗模型额度。

## 本地开发

运行 `bun test verify.test.ts` 执行本地测试。测试会在加载引擎前隔离新旧两个状态文件。验证实际安装时，请使用独立的守护进程目录和状态文件。

Paseo 的[运行时边界](https://paseo.sh/docs/reference/plugins#runtime-modules)也会检查类型导入。服务端从 `@getpaseo/plugin/server` 提供的 `paseo` 上下文推导发送参数类型。通过类型检查后，还需要在测试实例中验证插件能否加载。

[中文发布页](OVERVIEW.zh-CN.md)和[英文发布页](OVERVIEW.md)遵循 [Paseo 多语言发布规范](https://paseo.sh/docs/plugins/publishing#other-languages)。
