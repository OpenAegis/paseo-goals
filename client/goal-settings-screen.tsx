import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { ComposerPill, SettingsCard, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { Goal } from "../shared/goal";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { GoalStatusRow } from "./goal-status-row";
import { STATUS_ICON } from "./goal-footer";

export function GoalSettingsScreen({ theme }: PluginSurfaceProps) {
  const { t } = useTranslation(goalText);
  const settings = useSettings(goalSettings);

  const previewGoal: Goal = {
    agentId: "preview",
    objective: t("preview.objective"),
    status: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    nudges: 4,
    maxNudges: 20,
    consecutiveFailures: 0,
  };
  const noop = () => {};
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
                { label: t("settings.positionFooter"), value: "footer" },
                { label: t("settings.positionPill"), value: "pill" },
              ]}
              onValueChange={(value) => {
                void settings.save(
                  { ...settings.values, statusPosition: value },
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
          <View testID="settings-preview" style={{ padding: 12, gap: 8 }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
              {position === "footer" ? t("preview.footerHint") : t("preview.pillHint")}
            </Text>
            {position === "footer" ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.surface1,
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}
              >
                <GoalStatusRow
                  goal={previewGoal}
                  theme={theme}
                  busy={false}
                  editing={false}
                  onEditStart={noop}
                  onEditDone={noop}
                  onPause={noop}
                  onResume={noop}
                  onClear={noop}
                  onEditSave={async () => true}
                />
              </View>
            ) : (
              <View style={{ flexDirection: "row" }}>
                <ComposerPill
                  icon={STATUS_ICON[previewGoal.status]}
                  label={`${previewGoal.nudges}/${previewGoal.maxNudges}`}
                  title={previewGoal.objective}
                  onPress={noop}
                />
              </View>
            )}
          </View>
        </SettingsCard>
      </SettingsSection>
      </SettingsSection>
    </>
  );
}
