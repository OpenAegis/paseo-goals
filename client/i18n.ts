import { defineTranslations } from "@getpaseo/plugin/client";

export const goalText = defineTranslations({
  resources: {
    en: {
      command: {
        description: "Set a persistent goal for this agent, or schedule a recurring one",
        argumentHint:
          "<objective> | status | pause | resume | clear | --max=N <objective> | --every 30m [--cron expr] [--name n] [--provider p] [--cwd d] [--max-runs n] [--expires-in d] <objective>",
        screenTitle: "Goals",
        sidebarLabel: "Goals",
        commandCenterTitle: "Goal Command",
      },
      status: {
        active: "active",
        paused: "paused",
        completed: "completed",
        blocked: "blocked",
      },
      phase: {
        set: { label: "Goal set" },
        status: { label: "Goal status" },
        nudge: { label: "Auto-continue" },
        complete: { label: "Goal complete" },
        blocked: { label: "Goal blocked" },
        paused: { label: "Goal paused" },
        resumed: { label: "Goal resumed" },
        cleared: { label: "Goal cleared" },
        failed: { label: "Turn failed" },
        limit: { label: "Limit reached" },
        scheduled: { label: "Scheduled" },
        edited: { label: "Goal edited" },
        notice: { label: "Notice" },
      },
      captions: {
        sentAsGoal: "🎯 Sent as goal",
        scheduledGoalCreated: "⏱ Scheduled goal created",
      },
      attachment: {
        title: "Goal",
        pickerTitle: "Attach or create a goal",
        searchPlaceholder: "Search goals",
        createTitle: "Create goal: {query}",
      },
      buttons: {
        pause: "Pause",
        resume: "Resume",
        clear: "Clear",
        openAgent: "Open agent",
        edit: "Edit",
        save: "Save",
        cancel: "Cancel",
      },
      settings: {
        title: "Goal Command",
        languageLabel: "Language",
        languageHint: "Auto follows your app language (detected once); picker rows and server-rendered labels use it.",
        languageAuto: "Auto-detect",
        instructionsDisplayLabel: "Goal instructions delivery",
        instructionsDisplayHint:
          "How the goal-mode instructions reach the agent. Chip attaches them to your verbatim message; Hidden sends nothing extra (the agent learns the protocol from the first continue message); Inline appends them to the message text.",
        chip: "Attachment chip",
        hidden: "Hidden",
        inline: "Inline in message",
        statusPositionLabel: "Goal status position",
        statusPositionHint:
          "Pill anchors in the composer track at every scroll position; the footer card sits at the tail of the transcript, so it can sit high in a short chat.",
        positionFooter: "Chat footer card",
        positionPill: "Composer pill",
        positionPinned: "Pinned below pill track",
        hideGoalPrefixLabel: "Hide /goal prefix",
        hideGoalPrefixHint:
          "On: the kickoff bubble shows only your arguments. Off: the full /goal <args> text.",
        indicatorStyleLabel: "Sent-as-goal indicator",
        indicatorStyleHint:
          "Badge prepends a compact goal badge to the kickoff message itself; caption shows the small line below the bubble.",
        indicatorBadge: "Badge on the message",
        counterStyleLabel: "Nudge counter",
        counterStyleHint: "How the auto-continue counter renders on the status card",
        counterFraction: "n/total",
        counterCompact: "Compact",
        counterHidden: "Hidden",
        showStatusTextLabel: "Status text",
        showStatusTextHint: "Show the uppercase status label next to the icon",
        objectiveLengthLabel: "Objective length",
        objectiveLengthHint: "Truncation length on compact surfaces like the composer pill",
        lengthShort: "Short",
        lengthMedium: "Medium",
        lengthLong: "Long",
        buttonLabelsLabel: "Button labels",
        buttonLabelsHint: "Show text labels next to action icons",
        defaultMaxNudgesLabel: "Default continue limit",
        defaultMaxNudgesHint: "Auto-continue limit for new goals; 0 or empty = unlimited",
        indicatorCaption: "Caption line",
      },
      badge: {
        goal: "goal",
      },
      kickoff: {
        chipCaption: "carries goal instructions · auto-continue limit {{value}}",
        inlineBody:
          'Goal mode: keep working toward "{{objective}}". Each turn end auto-continues until done or the limit ({{value}}). Finish with <goal-complete/>, or <goal-blocked>reason</goal-blocked> if stuck.',
      },
      edit: {
        limitLabel: "Limit",
        limitHint: "empty or 0 = unlimited",
        objectivePlaceholder: "Objective",
      },
      preview: {
        title: "Preview",
        objective: "Publish the goal plugin",
        transcriptLabel: "messages",
        pillTrackLabel: "pills",
        otherPillLabel: "progress · 3 tasks",
        composerPlaceholder: "Message the agent…",
        userMessage: "/goal publish the plugin",
        assistantMessage: "Working on it — building and verifying now…",
        footerHint: "How the footer card looks at the bottom of the chat:",
        pillHint: "How the pill looks above the composer:",
      },
      footer: {
        loading: "…",
      },
      common: {
        autoContinue: "auto-continue {{value}}",
      },
      screen: {
        headerHint:
          "Goals keep working across turns. Start one in any agent with /goal <objective>, or schedule a recurring one with /goal --every 30m <objective>.",
        loading: "Loading goals…",
        empty: "No goals yet. Goals are stored per agent on this host.",
      },
    },
    zh: {
      command: {
        description: "为此代理设置持续目标，或创建周期性目标",
        argumentHint:
          "<objective> | status | pause | resume | clear | --max=N <objective> | --every 30m [--cron expr] [--name n] [--provider p] [--cwd d] [--max-runs n] [--expires-in d] <objective>",
        screenTitle: "目标",
        sidebarLabel: "目标",
        commandCenterTitle: "目标命令",
      },
      status: {
        active: "进行中",
        paused: "已暂停",
        completed: "已完成",
        blocked: "受阻",
      },
      phase: {
        set: { label: "目标已设置" },
        status: { label: "目标状态" },
        nudge: { label: "自动续跑" },
        complete: { label: "目标已完成" },
        blocked: { label: "目标受阻" },
        paused: { label: "目标已暂停" },
        resumed: { label: "目标已恢复" },
        cleared: { label: "目标已清除" },
        failed: { label: "轮次失败" },
        limit: { label: "已达上限" },
        scheduled: { label: "已创建定时" },
        edited: { label: "目标已更新" },
        notice: { label: "提示" },
      },
      captions: {
        sentAsGoal: "🎯 已作为目标发送",
        scheduledGoalCreated: "⏱ 已创建定时目标",
      },
      attachment: {
        title: "目标",
        pickerTitle: "附加或创建目标",
        searchPlaceholder: "搜索目标",
        createTitle: "创建目标：{query}",
      },
      buttons: {
        pause: "暂停",
        resume: "恢复",
        clear: "清除",
        openAgent: "打开代理",
        edit: "编辑",
        save: "保存",
        cancel: "取消",
      },
      settings: {
        title: "目标命令",
        languageLabel: "语言",
        languageHint: "自动跟随应用语言（只检测一次并持久化）；picker 列表与服务端渲染的文案使用此语言。",
        languageAuto: "自动检测",
        instructionsDisplayLabel: "目标指令投递方式",
        instructionsDisplayHint:
          "目标模式指令如何送达代理。附件：指令作为附件挂在你的原文消息上；隐藏：不发送额外内容（代理从第一条续跑消息中学习协议）；内联：指令直接附加在消息文本中。",
        chip: "附件",
        hidden: "隐藏",
        inline: "内联在消息中",
        statusPositionLabel: "目标状态位置",
        statusPositionHint:
          "胶囊在任何滚动位置都锚定在输入框上方；底部卡片位于消息流末尾，聊天内容短时位置可能偏高。",
        positionFooter: "对话底部卡片",
        positionPill: "输入框胶囊",
        positionPinned: "固定在胶囊轨下方",
        hideGoalPrefixLabel: "隐藏 /goal 前缀",
        hideGoalPrefixHint:
          "开启：气泡只显示参数原文。关闭：显示完整 /goal <参数> 文本。",
        indicatorStyleLabel: "目标发送指示样式",
        indicatorStyleHint:
          "徽标：在启动消息开头显示紧凑的目标徽标；小字：在气泡下方显示一行提示。",
        indicatorBadge: "消息上的徽标",
        indicatorCaption: "小字提示",
      },
      badge: {
        goal: "目标",
      },
      kickoff: {
        chipCaption: "已附带目标指令 · 自动续跑上限 {{value}}",
        inlineBody:
          "目标模式：持续推进「{{objective}}」。每轮结束后自动续跑，直到完成或达到上限（{{value}} 次）。完成时输出 <goal-complete/>，受阻时输出 <goal-blocked>原因</goal-blocked>。",
      },
      edit: {
        limitLabel: "上限",
        limitHint: "留空或 0 = 无限",
        objectivePlaceholder: "目标内容",
      },
      preview: {
        title: "预览",
        objective: "发布 goal 插件",
        transcriptLabel: "消息区",
        pillTrackLabel: "胶囊轨",
        otherPillLabel: "progress · 3 个任务",
        composerPlaceholder: "给代理发消息…",
        userMessage: "/goal 发布 goal 插件",
        assistantMessage: "正在处理 —— 构建和验证中…",
        footerHint: "对话底部状态卡效果：",
        pillHint: "输入框上方胶囊效果：",
      },
      footer: {
        loading: "…",
      },
      common: {
        autoContinue: "自动续跑 {{value}}",
      },
      screen: {
        headerHint:
          "目标可跨多轮对话持续推进。在任意代理中输入 /goal <目标> 启动，或用 /goal --every 30m <目标> 创建周期性目标。",
        loading: "正在加载目标…",
        empty: "暂无目标。目标按代理分别存储在本机上。",
      },
    },
  },
});
