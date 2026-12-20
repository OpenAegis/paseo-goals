import { defineAttachmentSource } from "@getpaseo/plugin";
import { goalSearchRpc } from "../shared/attachment";
import { goalText } from "./i18n";

export const goalAttachmentSource = defineAttachmentSource({
  id: "goal",
  title: goalText.message("attachment.title"),
  icon: "Target",
  pickerTitle: goalText.message("attachment.pickerTitle"),
  searchPlaceholder: goalText.message("attachment.searchPlaceholder"),
  search: goalSearchRpc,
});
