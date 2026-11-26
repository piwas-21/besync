/**
 * BeSync Discover Screen — Card Stack
 *
 * R2.1: The core discovery experience. Tinder-style card stack with
 * BeSync's anti-dopamine twist (limited daily picks, karma badges).
 *
 * Market Analysis:
 * - Tinder: Infinite swipe, left/right
 * - Bumble: Similar to Tinder
 * - Hinge: Scrollable profiles with specific prompts
 * - BeSync: Limited picks + card stack + Sync Signal (super like)
 *
 * Enhancement: Remaining picks counter shown prominently (transparency).
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  PanResponder,
  Dimensions,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { photosApi } from '../../api/photos';
import { discoveryApi, DiscoveryProfile } from '../../api/discover';
import { track } from '../../services/analytics';
import { safetyApi, getSafetyErrorMessage } from '../../api/safety';
import { emitUserBlocked, subscribeUserBlocked } from '../../services/safetyEvents';
import { ReportModal } from '../../components/ReportModal';
import { SyncSignalModal } from '../../components/SyncSignalModal';
import { IntentionBadge } from '../../components/IntentionBadge';
import { VoicePromptBubble } from '../../components/VoicePromptBubble';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;

type PhotoGate = 'checking' | 'open' | 'needs-photo' | 'needs-profile' | 'error';

/** Discover is only available once the user has at least one photo. */
export const DiscoverScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const [gate, setGate] = useState<PhotoGate>('checking');
  const [attempt, setAttempt] = useState(0);
  // The attempt value of the last check. A changed attempt means an explicit retry.
  const checkedAttemptRef = useRef<number | null>(null);
  // True once any check has produced a gate. Until then every check is explicit,
  // so an interrupted first check can never leave the spinner up forever.
  const resolvedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      // First check and explicit Retry show the spinner. A plain tab refocus re-checks
      // silently, so the mounted deck (and its place in the feed) is not torn down.
      const explicit = !resolvedRef.current || checkedAttemptRef.current !== attempt;
      checkedAttemptRef.current = attempt;
      if (explicit) {
        // The spinner is up until this check lands; if it is interrupted, the next
        // focus must be explicit again.
        resolvedRef.current = false;
        setGate('checking');
      }
      photosApi
        .list()
        .then((photos) => {
          if (!active) return;
          resolvedRef.current = true;
          setGate(photos.length > 0 ? 'open' : 'needs-photo');
        })
        .catch((err) => {
          if (!active) return;
          // A silent re-check that fails keeps the current gate: it never opens Discover
          // and never tears down a working deck over a transient error.
          if (!explicit) return;
          // 404 = no profile yet. Any other failure fails closed with a retry,
          // so the photo rule cannot be bypassed by a server or auth error.
          resolvedRef.current = true;
          setGate(err?.response?.status === 404 ? 'needs-profile' : 'error');
        });
      return () => {
        active = false;
      };
    }, [attempt]),
  );

  if (gate === 'error') {
    return (
      <View style={styles.photoGate}>
        <Text style={styles.photoGateTitle}>Couldn't load Discover</Text>
        <Text style={styles.photoGateText}>Check your connection and try again.</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.photoGateButton} onPress={() => setAttempt((n) => n + 1)}>
          <Text style={styles.photoGateButtonText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (gate === 'checking') {
    return (
      <View style={styles.photoGate}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (gate !== 'open') {
    return (
      <View style={styles.photoGate}>
        <Text style={styles.photoGateTitle}>Add a photo to start discovering</Text>
        <Text style={styles.photoGateText}>
          Profiles need at least one photo before you can see and be seen.
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.photoGateButton}
          onPress={() =>
            navigation.navigate('EditProfile', { mode: gate === 'needs-profile' ? 'create' : 'edit' })
          }
        >
          <Text style={styles.photoGateButtonText}>
            {gate === 'needs-profile' ? 'Create profile' : 'Add a photo'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return <DiscoverDeck />;
};

const DiscoverDeck: React.FC = () => {
  const navigation = useNavigation<any>();
  const [profiles, setProfiles] = useState<DiscoveryProfile[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingPicks, setRemainingPicks] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(0);
  const [loading, setLoading] = useState(true);
  const [matchNotification, setMatchNotification] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [signalOpen, setSignalOpen] = useState(false);

  const position = useRef(new Animated.ValueXY()).current;
  const rotation = position.x.interpolate({
    inputRange: [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
    outputRange: ['-15deg', '0deg', '15deg'],
  });

  const likeOpacity = position.x.interpolate({
    inputRange: [0, SCREEN_WIDTH * 0.25],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const passOpacity = position.x.interpolate({
    inputRange: [-SCREEN_WIDTH * 0.25, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const nextCardScale = position.x.interpolate({
    inputRange: [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
    outputRange: [1, 0.92, 1],
    extrapolate: 'clamp',
  });

  // Load discovery feed
  const loadFeed = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const feed = await discoveryApi.getFeed();
      setProfiles(feed.profiles);
      setRemainingPicks(feed.remainingPicks);
      setDailyLimit(feed.dailyLimit);
      setCurrentIndex(0);
    } catch (err) {
      setError('Failed to load profiles. Pull down to retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleSwipeComplete = async (direction: 'left' | 'right') => {
    const profile = profiles[currentIndex];
    if (!profile) return;

    if (direction === 'right') {
      try {
        const result = await discoveryApi.like(profile.id);
        if (result.isMatch) {
          track('match_created');
          setMatchNotification(profile.displayName);
          setTimeout(() => setMatchNotification(null), 3000);
        }
        setRemainingPicks((prev) => Math.max(0, prev - 1));
      } catch {
        // Silent failure for network issues
      }
    } else {
      try {
        await discoveryApi.pass(profile.id);
      } catch {
        // Silent failure
      }
    }

    setCurrentIndex((prev) => prev + 1);
    position.setValue({ x: 0, y: 0 });
  };

  // The removed profile's slot is taken by the next one (currentIndex unchanged).
  const removeProfile = (profileId: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== profileId));
    position.setValue({ x: 0, y: 0 });
  };

  const blockInFlight = useRef(false);

  // Blocked/reported elsewhere (public profile, chat): drop that user from the deck.
  const removeProfileRef = useRef(removeProfile);
  removeProfileRef.current = removeProfile;
  useEffect(() => subscribeUserBlocked((id) => removeProfileRef.current(id)), []);

  const handleBlock = () => {
    const profile = profiles[currentIndex];
    if (!profile || blockInFlight.current) return;
    Alert.alert(
      'Block User',
      `Block ${profile.displayName}? They won't be able to see your profile or contact you. You can unblock them in Settings.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            if (blockInFlight.current) return;
            blockInFlight.current = true;
            try {
              await safetyApi.blockUser(profile.id);
              track('block_submitted');
              emitUserBlocked(profile.id);
            } catch (err) {
              Alert.alert(
                'Error',
                getSafetyErrorMessage(err, 'Failed to block user. Please try again.'),
              );
            } finally {
              blockInFlight.current = false;
            }
          },
        },
      ],
    );
  };

  // The PanResponder is created once; it must call the latest handler so it
  // never sees the first render's empty `profiles`.
  const swipeHandlerRef = useRef(handleSwipeComplete);
  swipeHandlerRef.current = handleSwipeComplete;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, gesture) => {
        position.setValue({ x: gesture.dx, y: gesture.dy });
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx > SWIPE_THRESHOLD) {
          Animated.spring(position, {
            toValue: { x: SCREEN_WIDTH + 100, y: gesture.dy },
            useNativeDriver: false,
          }).start(() => swipeHandlerRef.current('right'));
        } else if (gesture.dx < -SWIPE_THRESHOLD) {
          Animated.spring(position, {
            toValue: { x: -SCREEN_WIDTH - 100, y: gesture.dy },
            useNativeDriver: false,
          }).start(() => swipeHandlerRef.current('left'));
        } else {
          Animated.spring(position, {
            toValue: { x: 0, y: 0 },
            friction: 5,
            useNativeDriver: false,
          }).start();
        }
      },
    }),
  ).current;

  const handleButtonLike = () => {
    Animated.spring(position, {
      toValue: { x: SCREEN_WIDTH + 100, y: 0 },
      useNativeDriver: false,
    }).start(() => handleSwipeComplete('right'));
  };

  const handleButtonPass = () => {
    Animated.spring(position, {
      toValue: { x: -SCREEN_WIDTH - 100, y: 0 },
      useNativeDriver: false,
    }).start(() => handleSwipeComplete('left'));
  };

  // Loading state
  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Finding people near you...</Text>
      </View>
    );
  }

  // Error state
  if (error) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorEmoji}>😕</Text>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.retryButton} onPress={loadFeed}>
          <Text style={styles.retryText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // No more profiles
  if (currentIndex >= profiles.length) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.emptyEmoji}>🌙</Text>
        <Text style={styles.emptyTitle}>That's everyone for now</Text>
        <Text style={styles.emptySubtitle}>
          {remainingPicks > 0
            ? `You have ${remainingPicks} picks left today. Check back later for new people.`
            : 'You\'ve used all your picks today. Come back tomorrow!'}
        </Text>
      </View>
    );
  }

  const currentProfile = profiles[currentIndex];
  const nextProfile = profiles[currentIndex + 1];
  const primaryPhoto = currentProfile?.photos.find((p) => p.isPrimary) || currentProfile?.photos[0];

  return (
    <View style={styles.container}>
      {/* Header with remaining picks */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Discover</Text>
        <View style={styles.picksCounter}>
          <Text style={styles.picksText}>
            {remainingPicks}/{dailyLimit}
          </Text>
          <Text style={styles.picksLabel}>picks left</Text>
        </View>
      </View>

      {/* Match notification */}
      {matchNotification && (
        <View style={styles.matchBanner}>
          <Text style={styles.matchText}>
            🎉 It's a match with {matchNotification}!
          </Text>
        </View>
      )}

      {/* Card Stack */}
      <View style={styles.cardStack}>
        {/* Next card (behind) */}
        {nextProfile && (
          <Animated.View
            style={[
              styles.card,
              styles.nextCard,
              { transform: [{ scale: nextCardScale }] },
            ]}
          >
            <View style={styles.cardInfo}>
              <Text style={styles.cardName}>{nextProfile.displayName}</Text>
            </View>
          </Animated.View>
        )}

        {/* Current card (front) */}
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.card,
            {
              transform: [
                { translateX: position.x },
                { translateY: position.y },
                { rotate: rotation },
              ],
            },
          ]}
        >
          {/* Like/Pass overlays */}
          <Animated.View style={[styles.swipeOverlay, styles.likeOverlay, { opacity: likeOpacity }]}>
            <Text style={styles.overlayText}>LIKE</Text>
          </Animated.View>
          <Animated.View style={[styles.swipeOverlay, styles.passOverlay, { opacity: passOpacity }]}>
            <Text style={styles.overlayText}>PASS</Text>
          </Animated.View>

          {/* Profile content */}
          <View style={styles.cardImageContainer}>
            {primaryPhoto ? (
              <Image
                source={{ uri: primaryPhoto.url }}
                style={styles.cardImage}
                accessibilityLabel={`${currentProfile?.displayName ?? "Profile"} photo`}
              />
            ) : (
              <View style={styles.noPhotoPlaceholder}>
                <Text style={styles.noPhotoEmoji}>👤</Text>
              </View>
            )}
          </View>

          <View style={styles.cardInfo}>
            <View style={styles.cardNameRow}>
              <Text style={styles.cardName}>{currentProfile?.displayName}</Text>
              <Text style={styles.cardAge}>, {currentProfile?.age}</Text>
            </View>

            {currentProfile?.bio && (
              <Text style={styles.cardBio} numberOfLines={3}>
                {currentProfile.bio}
              </Text>
            )}

            {currentProfile?.prompts?.some(p => p.voiceUrl) && (
              <View style={{ marginTop: 8 }}>
                {currentProfile.prompts
                  .filter(p => p.voiceUrl)
                  .slice(0, 2)
                  .map(p => (
                    <VoicePromptBubble
                      key={p.id}
                      voiceUrl={p.voiceUrl!}
                      duration={p.voiceDuration ?? 0}
                      promptText={p.prompt.text}
                      size="sm"
                    />
                  ))}
              </View>
            )}

            <View style={styles.badgeRow}>
              {currentProfile?.badges.map((badge, i) => (
                <View key={i} style={styles.badge}>
                  <Text style={styles.badgeText}>{badge}</Text>
                </View>
              ))}
              {currentProfile?.datingMode && (
                <IntentionBadge mode={currentProfile.datingMode} size="sm" />
              )}
            </View>
          </View>
        </Animated.View>
      </View>

      {/* Action buttons */}
      <View style={styles.actionButtons}>
        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.actionButton, styles.passButton]}
          onPress={handleButtonPass}
          accessibilityLabel={`Pass ${currentProfile?.displayName ?? "profile"}`}
        >
          <Text style={styles.actionButtonIcon}>✕</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.actionButton, styles.likeButton]}
          onPress={handleButtonLike}
          accessibilityLabel={`Like ${currentProfile?.displayName ?? "profile"}`}
        >
          <Text style={styles.actionButtonIcon}>♥</Text>
        </TouchableOpacity>
      </View>

      {/* Safety actions */}
      <View style={styles.safetyRow}>
        <TouchableOpacity
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => setReportOpen(true)}
          accessibilityLabel="Report"
          style={styles.safetyButton}
        >
          <Text style={styles.safetyText}>Report</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => setSignalOpen(true)}
          accessibilityLabel="Send Sync Signal"
          style={styles.safetyButton}
        >
          <Text style={[styles.safetyText, styles.signalText]}>Send Sync Signal</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={handleBlock}
          accessibilityLabel="Block"
          style={styles.safetyButton}
        >
          <Text style={[styles.safetyText, styles.safetyDanger]}>Block</Text>
        </TouchableOpacity>
      </View>

      {currentProfile && (
        <ReportModal
          visible={reportOpen}
          onClose={() => setReportOpen(false)}
          onReported={() => {
            setReportOpen(false);
            emitUserBlocked(currentProfile.id);
          }}
          targetUserId={currentProfile.id}
          targetUserName={currentProfile.displayName}
        />
      )}

      {currentProfile && (
        <SyncSignalModal
          visible={signalOpen}
          onClose={() => setSignalOpen(false)}
          onSent={() => {
            setSignalOpen(false);
            // Drop the profile so a second send (409) is not possible from the deck.
            removeProfile(currentProfile.id);
            Alert.alert('Sync Signal sent', `Your note is on its way to ${currentProfile.displayName}.`);
          }}
          onProfileUnavailable={() => {
            setSignalOpen(false);
            removeProfile(currentProfile.id);
          }}
          onOpenPremium={() => {
            setSignalOpen(false);
            navigation.navigate('Premium');
          }}
          onOpenVerification={() => {
            setSignalOpen(false);
            navigation.navigate('Verification');
          }}
          targetUserId={currentProfile.id}
          targetUserName={currentProfile.displayName}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  photoGate: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  photoGateTitle: {
    fontSize: FONT_SIZES.xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  photoGateText: {
    marginTop: SPACING.sm,
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  photoGateButton: {
    marginTop: SPACING.lg,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl,
  },
  photoGateButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.md,
  },
  headerTitle: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  picksCounter: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  picksText: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '700',
    color: COLORS.primary,
  },
  picksLabel: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
  },
  matchBanner: {
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginHorizontal: SPACING.lg,
    borderRadius: 12,
    alignItems: 'center',
  },
  matchText: {
    color: COLORS.primary,
    fontWeight: '600',
    fontSize: FONT_SIZES.md,
  },
  cardStack: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: SCREEN_WIDTH - 40,
    height: SCREEN_HEIGHT * 0.55,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    position: 'absolute',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    // Shadow
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  nextCard: {
    top: 10,
  },
  swipeOverlay: {
    position: 'absolute',
    top: 50,
    zIndex: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 3,
  },
  likeOverlay: {
    left: 30,
    borderColor: '#4CAF50',
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
  },
  passOverlay: {
    right: 30,
    borderColor: '#FF5252',
    backgroundColor: 'rgba(255, 82, 82, 0.1)',
  },
  overlayText: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 2,
    color: COLORS.textPrimary,
  },
  cardImageContainer: {
    flex: 1,
    backgroundColor: '#1E1E2E',
  },
  cardImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  noPhotoPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
  },
  noPhotoEmoji: {
    fontSize: 80,
    opacity: 0.3,
  },
  cardInfo: {
    padding: SPACING.md,
  },
  cardNameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  cardName: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  cardAge: {
    fontSize: FONT_SIZES.lg,
    color: COLORS.textSecondary,
    marginLeft: 4,
  },
  cardBio: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
    lineHeight: 20,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: SPACING.sm,
  },
  badge: {
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    color: COLORS.primary,
    fontSize: FONT_SIZES.xs,
    fontWeight: '600',
  },
  intentionBadge: {
    backgroundColor: 'rgba(99, 102, 241, 0.08)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: 12,
  },
  intentionText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textSecondary,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.xl,
    paddingBottom: SPACING.xl,
    paddingTop: SPACING.md,
  },
  actionButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
  },
  passButton: {
    borderColor: '#FF5252',
    backgroundColor: 'rgba(255, 82, 82, 0.1)',
  },
  likeButton: {
    borderColor: '#4CAF50',
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
  },
  safetyRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.xl,
    paddingBottom: SPACING.md,
  },
  safetyButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  safetyText: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
  },
  safetyDanger: {
    color: COLORS.error,
  },
  signalText: {
    color: COLORS.primary,
  },
  actionButtonIcon: {
    fontSize: 28,
    color: COLORS.textPrimary,
  },
  loadingText: {
    color: COLORS.textMuted,
    marginTop: SPACING.md,
    fontSize: FONT_SIZES.md,
  },
  errorEmoji: {
    fontSize: 48,
    marginBottom: SPACING.md,
  },
  errorText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZES.md,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  retryText: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  emptyEmoji: {
    fontSize: 64,
    marginBottom: SPACING.lg,
  },
  emptyTitle: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  emptySubtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});

export default DiscoverScreen;
