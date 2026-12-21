import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsInput, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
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
            <SettingsSelect
              label={t("settings.counterStyleLabel")}
              hint={t("settings.counterStyleHint")}
              value={settings.values.counterStyle}
              options={[
                { label: t("settings.counterFraction"), value: "fraction" },
                { label: t("settings.counterCompact"), value: "compact" },
                { label: t("settings.counterHidden"), value: "hidden" },
              ]}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, counterStyle: value },
                  settings["revision"],
                );
              }}
            />
            <SettingsSwitch
              label={t("settings.showStatusTextLabel")}
              hint={t("settings.showStatusTextHint")}
              value={settings.values.showStatusText}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, showStatusText: value },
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
              label={t("settings.sentIndicatorStyleLabel")}
              hint={t("settings.sentIndicatorStyleHint")}
              value={settings.values.sentIndicatorStyle}
              options={[
                { label: t("settings.indicatorCaption"), value: "caption" },
                { label: t("settings.indicatorBadge"), value: "badge" },
                { label: t("settings.indicatorNone"), value: "none" },
              ]}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, sentIndicatorStyle: value },
                  settings["revision"],
                );
              }}
            />
            <SettingsSelect
              label={t("settings.objectiveLengthLabel")}
              hint={t("settings.objectiveLengthHint")}
              value={settings.values.objectiveLength}
              options={[
                { label: t("settings.lengthShort"), value: "short" },
                { label: t("settings.lengthMedium"), value: "medium" },
                { label: t("settings.lengthLong"), value: "long" },
              ]}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, objectiveLength: value },
                  settings["revision"],
                );
              }}
            />
            <SettingsSwitch
              label={t("settings.buttonLabelsLabel")}
              hint={t("settings.buttonLabelsHint")}
              value={settings.values.buttonLabels}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, buttonLabels: value },
                  settings["revision"],
                );
              }}
            />
            <SettingsInput
              label={t("settings.defaultMaxNudgesLabel")}
              hint={t("settings.defaultMaxNudgesHint")}
              initialValue={settings.values.defaultMaxNudges === 0 ? "" : String(settings.values.defaultMaxNudges)}
              placeholder="∞"
              onChangeText={(text) => {
                const trimmed = text.trim();
                if (trimmed !== "" && (!/^\d+$/.test(trimmed) || Number(trimmed) < 0)) {
                  return;
                }
                void settings.save(
                  { ...settings.values, defaultMaxNudges: trimmed === "" ? 0 : Number(trimmed) },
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
