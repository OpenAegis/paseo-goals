import { defineAttachmentSource, defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const goalSearchRpc = defineRpc({
  name: "goal.search",
  input: z.object({ query: z.string() }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        identifier: z.string(),
        title: z.string(),
        subtitle: z.string().optional(),
        url: z.url(),
        text: z.string(),
        resourceType: z.string(),
      }),
    ),
  }),
});

// PluginMessage resolution lives in the client bundle's module registry, so a
// shared-bundle import of client translations would split the instances.
// These three short strings stay bilingual literals instead.
export const goalAttachmentSource = defineAttachmentSource({
  id: "goal",
  title: "添加目标 · Add goal",
  icon: "Target",
  pickerTitle: "附加或创建目标 · Attach or create a goal",
  searchPlaceholder: "搜索或输入新目标 · Search or type a new goal",
  search: goalSearchRpc,
});
