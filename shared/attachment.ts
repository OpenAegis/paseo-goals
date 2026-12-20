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

import { goalText } from "../client/i18n";

export const goalAttachmentSource = defineAttachmentSource({
  id: "goal",
  title: goalText.message("attachment.title"),
  icon: "Target",
  pickerTitle: goalText.message("attachment.pickerTitle"),
  searchPlaceholder: goalText.message("attachment.searchPlaceholder"),
  search: goalSearchRpc,
});
