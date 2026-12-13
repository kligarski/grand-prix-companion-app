import ArrowUpwardIcon from "@expo/material-symbols/arrow_upward.xml";
import StopIcon from "@expo/material-symbols/stop.xml";
import { Host } from "@expo/ui";
import { FilledIconButton, Icon as ComposeIcon, SuggestionChip, Text as ComposeText } from "@expo/ui/jetpack-compose";
import { Button as SwiftUIButton } from "@expo/ui/swift-ui";
import { buttonBorderShape, buttonStyle, controlSize, disabled, labelStyle, tint } from "@expo/ui/swift-ui/modifiers";
import { memo, useRef, useState, type ComponentRef } from "react";
import { Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { AppText } from "@/components/ui";
import { createThemedStyles, radii, sizes, spacing, typography, useTheme } from "@/theme";

/** A question to ask with one tap: a bordered capsule button on iOS, a Material suggestion chip on Android. */
function Suggestion({ label, enabled, onPress }: { label: string; enabled: boolean; onPress: () => void }) {
  const { scheme, colors } = useTheme();
  return (
    <Host matchContents colorScheme={scheme}>
      {Platform.OS === "ios" ? (
        <SwiftUIButton
          label={label}
          onPress={onPress}
          modifiers={[
            buttonStyle("bordered"),
            buttonBorderShape("capsule"),
            controlSize("small"),
            tint(colors.link),
            disabled(!enabled),
          ]}
        />
      ) : (
        <SuggestionChip onClick={onPress} enabled={enabled}>
          <SuggestionChip.Label>
            <ComposeText>{label}</ComposeText>
          </SuggestionChip.Label>
        </SuggestionChip>
      )}
    </Host>
  );
}

type SendButtonProps = { mode: "send" | "stop"; enabled: boolean; onPress: () => void };

/** The round button next to the field: send, or stop while an answer is being written. */
function SendButton({ mode, enabled, onPress }: SendButtonProps) {
  const { scheme, colors } = useTheme();
  const label = mode === "send" ? "Send" : "Stop";
  return (
    <Host matchContents colorScheme={scheme}>
      {Platform.OS === "ios" ? (
        <SwiftUIButton
          label={label}
          systemImage={mode === "send" ? "arrow.up" : "stop.fill"}
          onPress={onPress}
          modifiers={[
            buttonStyle("borderedProminent"),
            buttonBorderShape("circle"),
            labelStyle("iconOnly"),
            controlSize("large"),
            tint(colors.primary),
            disabled(!enabled),
          ]}
        />
      ) : (
        <FilledIconButton
          onClick={onPress}
          enabled={enabled}
          colors={{ containerColor: colors.primary, contentColor: colors.onPrimary }}
        >
          <ComposeIcon source={mode === "send" ? ArrowUpwardIcon : StopIcon} contentDescription={label} />
        </FilledIconButton>
      )}
    </Host>
  );
}

type Props = {
  suggestions: string[];
  /** Whether a question can be asked: the model is ready and the race has loaded. */
  enabled: boolean;
  /** Whether an answer is being written. */
  busy: boolean;
  /** A short line above the field, e.g. why asking is off. */
  note?: string;
  onAsk: (question: string) => void;
  onStop: () => void;
};

/**
 * Suggested questions, the question field and the send button, at the bottom of the assistant.
 * Memoized, so a streaming answer doesn't re-render it.
 */
export const AssistantComposer = memo(function AssistantComposer({
  suggestions,
  enabled,
  busy,
  note,
  onAsk,
  onStop,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  // The field keeps its own text and only tells us about it: setting it back through `value` makes
  // iOS dictation insert the words a second time and move the cursor when it stops.
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState("");
  const canSend = enabled && !busy && text.trim().length > 0;

  const send = () => {
    if (!canSend) return;
    onAsk(text);
    // clear() doesn't call onChangeText.
    input.current?.clear();
    setText("");
  };

  return (
    <View style={layout.composer}>
      {note ? (
        <AppText variant="footnote" color="textSecondary" style={layout.note}>
          {note}
        </AppText>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={layout.suggestions}
      >
        {suggestions.map((suggestion) => (
          <Suggestion
            key={suggestion}
            label={suggestion}
            enabled={enabled && !busy}
            onPress={() => onAsk(suggestion)}
          />
        ))}
      </ScrollView>
      <View style={layout.inputRow}>
        <TextInput
          ref={input}
          style={styles.input}
          onChangeText={setText}
          placeholder="Ask about this race"
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.link}
          returnKeyType="send"
          enablesReturnKeyAutomatically
          onSubmitEditing={send}
          maxLength={300}
          accessibilityLabel="Question"
        />
        <SendButton mode={busy ? "stop" : "send"} enabled={busy || canSend} onPress={busy ? onStop : send} />
      </View>
    </View>
  );
});

const layout = StyleSheet.create({
  composer: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  note: {
    paddingHorizontal: spacing.lg,
  },
  suggestions: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
});

const useStyles = createThemedStyles(({ colors }) => ({
  input: {
    flex: 1,
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.fill,
    color: colors.text,
    fontSize: typography.body.fontSize,
  },
}));
