import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import type {
  MailTheme,
  RemoteImagePolicy,
  SwipeAction,
  ThemeMode,
} from "@unificamail/generated/accounts";

import {
  GlassButton,
  GlassPillGroup,
} from "@/components/glass/GlassPrimitives";
import { formatMobileError } from "@/lib/errors";
import { useUnificaMailApp } from "@/state/app-context";
import { useUnificaMailTheme } from "@/theme/theme-context";

const SWIPE_OPTIONS: SwipeAction[] = ["archive", "read", "star", "delete", "none"];

export default function SettingsScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { palette } = useUnificaMailTheme();
  const { settings, patchSettings, hostStatus, accounts, showToast } =
    useUnificaMailApp();
  const isPtBr = !i18n.language.toLowerCase().startsWith("en");

  const current = settings?.settings;

  const update = async (patch: Parameters<typeof patchSettings>[0]) => {
    try {
      await patchSettings(patch);
    } catch (error: unknown) {
      showToast(formatMobileError(error, t));
    }
  };

  const swipeLabel = (action: SwipeAction): string => {
    switch (action) {
      case "archive":
        return isPtBr ? "Arquivar" : "Archive";
      case "read":
        return isPtBr ? "Lida" : "Read";
      case "star":
        return isPtBr ? "Estrela" : "Star";
      case "delete":
        return isPtBr ? "Excluir" : "Delete";
      default:
        return isPtBr ? "Desativado" : "Off";
    }
  };

  if (!current) {
    return (
      <View style={[styles.container, { backgroundColor: palette.canvas }]} />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.canvas }]}>
      <Stack.Screen
        options={{
          title: t("settings:title", { defaultValue: "Settings" }),
        }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Accounts section */}
        <Pressable
          onPress={() => router.push("/accounts")}
          style={[styles.cardRow, { backgroundColor: palette.surface }]}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="mail-outline" size={20} color={palette.primary} />
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {t("accounts:manageAccounts", { defaultValue: "Accounts" })}
            </Text>
          </View>
          <View style={styles.rowRight}>
            <Text style={{ color: palette.textSubtle }}>{accounts.length}</Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={palette.textSubtle}
            />
          </View>
        </Pressable>

        {/* General: Language */}
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            {isPtBr ? "Idioma" : "Language"}
          </Text>
          <GlassPillGroup spacing={8}>
            {(
              [
                { value: "system", label: isPtBr ? "Seguir sistema" : "System" },
                { value: "pt-BR", label: "Português (Brasil)" },
                { value: "en", label: "English" },
              ] as const
            ).map((opt) => (
              <GlassButton
                key={opt.value}
                compact
                active={current.general.language === opt.value}
                onPress={() =>
                  void update({
                    general: { ...current.general, language: opt.value },
                  })
                }
                label={opt.label}
                accessibilityLabel={opt.label}
              />
            ))}
          </GlassPillGroup>
        </View>

        {/* Appearance */}
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            {isPtBr ? "Aparência" : "Appearance"}
          </Text>

          <Text style={[styles.subLabel, { color: palette.textMuted }]}>
            {isPtBr ? "Tema" : "Theme"}
          </Text>
          <GlassPillGroup spacing={8}>
            {(
              [
                { value: "system", label: isPtBr ? "Seguir sistema" : "System" },
                { value: "light", label: isPtBr ? "Claro" : "Light" },
                { value: "dark", label: isPtBr ? "Escuro" : "Dark" },
              ] as { value: ThemeMode; label: string }[]
            ).map((opt) => (
              <GlassButton
                key={opt.value}
                compact
                active={current.appearance.theme === opt.value}
                onPress={() =>
                  void update({
                    appearance: { ...current.appearance, theme: opt.value },
                  })
                }
                label={opt.label}
                accessibilityLabel={opt.label}
              />
            ))}
          </GlassPillGroup>

          <Text style={[styles.subLabel, { color: palette.textMuted }]}>
            {isPtBr ? "Tema do corpo do e-mail" : "Mail body theme"}
          </Text>
          <GlassPillGroup spacing={8}>
            {(
              [
                { value: "follow", label: isPtBr ? "Seguir aplicativo" : "Follow app" },
                { value: "light", label: isPtBr ? "Sempre claro" : "Always light" },
              ] as { value: MailTheme; label: string }[]
            ).map((opt) => (
              <GlassButton
                key={opt.value}
                compact
                active={current.appearance.mailTheme === opt.value}
                onPress={() =>
                  void update({
                    appearance: { ...current.appearance, mailTheme: opt.value },
                  })
                }
                label={opt.label}
                accessibilityLabel={opt.label}
              />
            ))}
          </GlassPillGroup>

          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>
              {isPtBr ? "Agrupar por data" : "Group by date"}
            </Text>
            <Switch
              value={current.appearance.groupByDate}
              onValueChange={(groupByDate) =>
                void update({
                  appearance: { ...current.appearance, groupByDate },
                })
              }
            />
          </View>

          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>
              {isPtBr ? "Mostrar divisórias na lista" : "Show list dividers"}
            </Text>
            <Switch
              value={current.appearance.listDividers}
              onValueChange={(listDividers) =>
                void update({
                  appearance: { ...current.appearance, listDividers },
                })
              }
            />
          </View>

          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>
              {isPtBr ? "Mostrar selo disponível offline" : "Show offline ready badge"}
            </Text>
            <Switch
              value={current.appearance.showOfflineMarker}
              onValueChange={(showOfflineMarker) =>
                void update({
                  appearance: { ...current.appearance, showOfflineMarker },
                })
              }
            />
          </View>
        </View>

        {/* Security & Privacy */}
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            {isPtBr ? "Privacidade e segurança" : "Privacy & Security"}
          </Text>
          <Text style={[styles.subLabel, { color: palette.textMuted }]}>
            {isPtBr ? "Imagens remotas" : "Remote images"}
          </Text>
          <GlassPillGroup spacing={8}>
            {(
              [
                { value: "ask", label: isPtBr ? "Perguntar" : "Ask" },
                { value: "automatic", label: isPtBr ? "Sempre" : "Always" },
                { value: "never", label: isPtBr ? "Nunca" : "Never" },
              ] as { value: RemoteImagePolicy; label: string }[]
            ).map((opt) => (
              <GlassButton
                key={opt.value}
                compact
                active={current.security.remoteImages === opt.value}
                onPress={() =>
                  void update({
                    security: { ...current.security, remoteImages: opt.value },
                  })
                }
                label={opt.label}
                accessibilityLabel={opt.label}
              />
            ))}
          </GlassPillGroup>
        </View>

        {/* Mail Interactions */}
        <View style={[styles.card, { backgroundColor: palette.surface }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            {isPtBr ? "Gestos e recursos de e-mail" : "Mail gestures & enhancements"}
          </Text>

          <Text style={[styles.subLabel, { color: palette.textMuted }]}>
            {isPtBr ? "Deslizar para a esquerda" : "Swipe left"}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <GlassPillGroup spacing={6}>
              {SWIPE_OPTIONS.map((action) => (
                <GlassButton
                  key={`left-${action}`}
                  compact
                  active={current.mail.swipeLeft === action}
                  onPress={() =>
                    void update({
                      mail: { ...current.mail, swipeLeft: action },
                    })
                  }
                  label={swipeLabel(action)}
                  accessibilityLabel={`Swipe left ${action}`}
                />
              ))}
            </GlassPillGroup>
          </ScrollView>

          <Text style={[styles.subLabel, { color: palette.textMuted }]}>
            {isPtBr ? "Deslizar para a direita" : "Swipe right"}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <GlassPillGroup spacing={6}>
              {SWIPE_OPTIONS.map((action) => (
                <GlassButton
                  key={`right-${action}`}
                  compact
                  active={current.mail.swipeRight === action}
                  onPress={() =>
                    void update({
                      mail: { ...current.mail, swipeRight: action },
                    })
                  }
                  label={swipeLabel(action)}
                  accessibilityLabel={`Swipe right ${action}`}
                />
              ))}
            </GlassPillGroup>
          </ScrollView>

          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>
              {isPtBr
                ? "Mover e-mail de verificação para a Lixeira após copiar"
                : "Move verification mail to Trash after copy"}
            </Text>
            <Switch
              value={current.mail.trashVerificationMailAfterCopy}
              onValueChange={(trashVerificationMailAfterCopy) =>
                void update({
                  mail: { ...current.mail, trashVerificationMailAfterCopy },
                })
              }
            />
          </View>

          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>
              {isPtBr
                ? "Marcar como lida ao arquivar ou excluir"
                : "Mark read on archive or delete"}
            </Text>
            <Switch
              value={current.mail.markReadOnArchiveOrDelete}
              onValueChange={(markReadOnArchiveOrDelete) =>
                void update({
                  mail: { ...current.mail, markReadOnArchiveOrDelete },
                })
              }
            />
          </View>
        </View>

        {/* Version footer */}
        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: palette.textSubtle }]}>
            UnificaMail Mobile 0.1.0 · Core {hostStatus?.coreVersion ?? "—"}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 48,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 18,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  rowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  card: {
    padding: 16,
    borderRadius: 18,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  subLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 2,
  },
  switchLabel: {
    flex: 1,
    fontSize: 14,
  },
  footer: {
    alignItems: "center",
    paddingTop: 8,
  },
  footerText: {
    fontSize: 12,
  },
});
