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
        notice: { label: "Notice" },
      },
      captions: {
        sentAsGoal: "🎯 Sent as goal",
        scheduledGoalCreated: "⏱ Scheduled goal created",
      },
      buttons: {
        pause: "Pause",
        resume: "Resume",
        clear: "Clear",
        openAgent: "Open agent",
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
        notice: { label: "提示" },
      },
      captions: {
        sentAsGoal: "🎯 已作为目标发送",
        scheduledGoalCreated: "⏱ 已创建定时目标",
      },
      buttons: {
        pause: "暂停",
        resume: "恢复",
        clear: "清除",
        openAgent: "打开代理",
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
