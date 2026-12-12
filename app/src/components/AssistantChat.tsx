import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useLive, useSessionData } from "@/api/LiveSessionProvider";
import type { SessionDetails } from "@/api/protocol";
import type { LiveSession } from "@/api/useLiveSession";
import type { AssistantModel } from "@/assistant/models";
import { useRaceAssistant, type LatestRace } from "@/assistant/useRaceAssistant";
import { AssistantComposer } from "@/components/AssistantComposer";
import { AssistantExchange } from "@/components/AssistantExchange";
import { ModelStatusCard } from "@/components/AssistantSetup";
import { AppText } from "@/components/ui";
import { useKeyboardVisible } from "@/hooks/useKeyboardVisible";
import { usePreferences } from "@/preferences/PreferencesProvider";
import { spacing } from "@/theme";

// The composer keeps clear of the home indicator, except above the keyboard, which covers it.
const BOTTOM_EDGES = ["bottom"] as const;
const NO_EDGES = [] as const;
/** How close to the end the viewer has to be for new text to keep the end in sight. */
const FOLLOW_DISTANCE = spacing.xxxl * 2;

/** The driver the suggestions ask about: the favourite if they're in this race, or else the leader. */
function suggestedDriver(session: SessionDetails | null, live: LiveSession | null, favourite: string | null) {
  if (!session) return null;
  if (favourite && session.drivers.some((driver) => driver.code === favourite)) return favourite;
  const leader = session.drivers.find((driver) => live?.state.drivers[driver.number]?.position === 1);
  return leader?.code ?? null;
}

function suggestionsFor(code: string | null): string[] {
  const general = "Who's on the oldest tyres?";
  return code ? [`When did ${code} last pit?`, `How many places has ${code} gained?`, general] : [general];
}

/** What the chat shows of the race. */
type RaceInfo = { hasRace: boolean; driver: string | null };

type FollowerProps = {
  onRace: (race: LatestRace | null) => void;
  onInfo: (info: RaceInfo) => void;
};

/**
 * Follows the live race, which updates four times a second, without re-rendering the chat: hands
 * every update to the model and reports what the chat shows only when that changes.
 */
function LiveRaceFollower({ onRace, onInfo }: FollowerProps) {
  const { session } = useSessionData();
  const { live } = useLive();
  const { favouriteDriverCode } = usePreferences();
  const hasRace = session !== null && live !== null;
  const driver = suggestedDriver(session, live, favouriteDriverCode);

  useEffect(() => {
    onRace(session && live ? { race: { session, state: live.state }, delayMs: live.delayMs } : null);
  }, [onRace, session, live]);

  useEffect(() => {
    onInfo({ hasRace, driver });
  }, [onInfo, hasRace, driver]);

  return null;
}

type Props = {
  model: AssistantModel;
  /** Whether the model files are being downloaded, rather than already on the phone. */
  showProgress: boolean;
  /** Starts again after an error. */
  onRetry: () => void;
};

/**
 * The assistant once the viewer agreed to the download: the model's progress, then the questions
 * and answers above the composer. The model stays in memory only while this is mounted.
 */
export function AssistantChat({ model, showProgress, onRetry }: Props) {
  const { status, exchanges, busy, ask, stop, setRace } = useRaceAssistant(model);
  const [raceInfo, setRaceInfo] = useState<RaceInfo>({ hasRace: false, driver: null });
  const suggestions = useMemo(() => suggestionsFor(raceInfo.driver), [raceInfo.driver]);
  const keyboardVisible = useKeyboardVisible();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // The keyboard avoider only knows its frame within its parent, so it's told where the chat
  // starts in the window: below the navigation bar or app bar.
  const container = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  const measureTop = () => container.current?.measureInWindow((_x, y) => setTop(y));

  // New text keeps the end in sight only while the viewer is there: scrolling back up to read
  // stops it, and coming back down or asking again starts it.
  const following = useRef(true);
  const followEnd = () => {
    if (following.current) scroll.current?.scrollToEnd({ animated: true });
  };
  const stopFollowing = () => {
    following.current = false;
  };
  const checkFollowing = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    following.current = contentSize.height - layoutMeasurement.height - contentOffset.y < FOLLOW_DISTANCE;
  };
  const onAsk = useCallback(
    (question: string) => {
      following.current = true;
      ask(question);
    },
    [ask],
  );

  const ready = status.phase === "ready";

  return (
    <View ref={container} onLayout={measureTop} style={styles.fill}>
      <LiveRaceFollower onRace={setRace} onInfo={setRaceInfo} />
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={top} style={styles.fill}>
        <ScrollView
          ref={scroll}
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={stopFollowing}
          onScrollEndDrag={checkFollowing}
          onMomentumScrollEnd={checkFollowing}
          // New text and a smaller view (the keyboard opening) both keep the latest answer in sight.
          onContentSizeChange={followEnd}
          onLayout={followEnd}
        >
          {status.phase !== "ready" ? (
            <ModelStatusCard status={status} showProgress={showProgress} onRetry={onRetry} />
          ) : exchanges.length === 0 ? (
            <AppText variant="callout" color="textSecondary" style={styles.intro}>
              Ask about this race: pit stops, gaps, tyres, places gained, penalties and flags.
            </AppText>
          ) : (
            exchanges.map((exchange) => <AssistantExchange key={exchange.id} exchange={exchange} />)
          )}
        </ScrollView>
        <SafeAreaView edges={keyboardVisible ? NO_EDGES : BOTTOM_EDGES}>
          <AssistantComposer
            suggestions={suggestions}
            enabled={ready && raceInfo.hasRace}
            busy={busy}
            note={ready && !raceInfo.hasRace ? "Asking opens once live timing has loaded." : undefined}
            onAsk={onAsk}
            onStop={stop}
          />
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  intro: {
    textAlign: "center",
    paddingHorizontal: spacing.lg,
  },
});
