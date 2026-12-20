import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { View } from "react-native";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { GoalStatusPreview } from "./goal-preview";

export function GoalSettingsScreen({ theme }: PluginSurfaceProps) {
  const { t } = useTranslation(goalText);
  const settings = useSettings(goalSettings);

  const position =
    settings.status === "ready" ? settings.values.statusPosition : "footer";

  return (
    <>
      <SettingsSection title={t("settings.title")}>
      <SettingsCard>
        {settings.status === "ready" ? (
          <>
            <SettingsSelect
              label={t("settings.instructionsDisplayLabel")}
              hint={t("settings.instructionsDisplayHint")}
              value={settings.values.instructionsDisplay}
              options={[
                { label: t("settings.chip"), value: "chip" },
                { label: t("settings.hidden"), value: "hidden" },
                { label: t("settings.inline"), value: "inline" },
              ]}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, instructionsDisplay: value },
                  settings["revision"],
                );
              }}
            />
            <SettingsSelect
              label={t("settings.statusPositionLabel")}
              hint={t("settings.statusPositionHint")}
              value={settings.values.statusPosition}
              options={[
                { label: t("settings.positionPill"), value: "pill" },
                { label: t("settings.positionPinned"), value: "pinned" },
                { label: t("settings.positionFooter"), value: "footer" },
              ]}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, statusPosition: value },
                  settings["revision"],
                );
              }}
            />
            <SettingsSelect
              label={t("settings.languageLabel")}
              hint={t("settings.languageHint")}
              value={settings.values.language}
              options={[
                { label: t("settings.languageAuto"), value: "auto" },
                { label: "中文", value: "zh" },
                { label: "English", value: "en" },
              ]}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, language: value },
                  settings["revision"],
                );
              }}
            />
            <SettingsSwitch
              label={t("settings.hideGoalPrefixLabel")}
              hint={t("settings.hideGoalPrefixHint")}
              value={settings.values.hideGoalPrefix}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, hideGoalPrefix: value },
                  settings["revision"],
                );
              }}
            />
            <SettingsSelect
              label={t("settings.indicatorStyleLabel")}
              hint={t("settings.indicatorStyleHint")}
              value={settings.values.sentIndicatorStyle}
              options={[
                { label: t("settings.indicatorBadge"), value: "badge" },
                { label: t("settings.indicatorCaption"), value: "caption" },
              ]}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, sentIndicatorStyle: value },
                  settings["revision"],
                );
              }}
            />
          </>
        ) : null}
      </SettingsCard>

      <SettingsSection title={t("preview.title")}>
        <SettingsCard>
          <View style={{ padding: 12 }}>
            <GoalStatusPreview theme={theme} position={position} />
          </View>
        </SettingsCard>
      </SettingsSection>
      </SettingsSection>
    </>
  );
}
