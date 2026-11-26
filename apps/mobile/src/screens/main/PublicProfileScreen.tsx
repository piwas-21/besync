/**
 * BeSync Public Profile Screen
 *
 * Read-only view of another user's profile (GET /profiles/:id, public DTO: no
 * location, no distance; prompts are included in that response). Offers Report
 * and Block. 404 (missing, inactive or blocked either way) shows a calm
 * "no longer available" state.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Dimensions,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { RootStackParamList } from '../../navigation/types';
import { profileApi, PublicProfile, PublicProfilePrompt } from '../../api/profile';
import { safetyApi, getSafetyErrorMessage } from '../../api/safety';
import { emitUserBlocked } from '../../services/safetyEvents';
import { track } from '../../services/analytics';
import { IntentionBadge } from '../../components/IntentionBadge';
import { PromptCard } from '../../components/PromptCard';
import { ReportModal } from '../../components/ReportModal';
import type { ProfilePrompt } from '../../api/prompts';

type Nav = NativeStackNavigationProp<RootStackParamList, 'PublicProfile'>;
type Route = RouteProp<RootStackParamList, 'PublicProfile'>;

const PHOTO_SIZE = Dimensions.get('window').width;

/** PromptCard expects the own-profile shape; fill the fields the public DTO omits. */
const toPromptCardData = (p: PublicProfilePrompt): ProfilePrompt => ({
  id: p.id,
  profileId: '',
  promptId: p.prompt.id,
  answer: p.answer,
  order: p.order,
  prompt: p.prompt as ProfilePrompt['prompt'],
  createdAt: '',
  updatedAt: '',
});

export const PublicProfileScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const { userId } = params;

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const blockInFlight = useRef(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setUnavailable(false);
    setProfile(null);
    try {
      setProfile(await profileApi.getProfile(userId));
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) setUnavailable(true);
      else setError('Failed to load this profile. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleBlock = () => {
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
              navigation.goBack();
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

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (unavailable || error || !profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>
          {unavailable ? 'This profile is no longer available' : error}
        </Text>
        {unavailable ? (
          <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => navigation.goBack()}>
            <Text style={styles.buttonText}>Go back</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={load}>
            <Text style={styles.buttonText}>Try Again</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const photos = [...profile.photos].sort((a, b) => a.order - b.order);
  const verified = profile.badges.includes('verified');

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {photos.length > 0 && (
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
            {photos.map((photo, index) => (
              <Image
                key={photo.url}
                source={{ uri: photo.url }}
                style={styles.photo}
                accessibilityLabel={`${profile.displayName} photo ${index + 1}`}
              />
            ))}
          </ScrollView>
        )}

        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{profile.displayName}</Text>
            <Text style={styles.age}>, {profile.age}</Text>
            {verified && (
              <View style={styles.verifiedBadge} accessibilityLabel="Verified">
                <Text style={styles.verifiedText}>Verified</Text>
              </View>
            )}
          </View>

          {profile.datingMode ? <IntentionBadge mode={profile.datingMode} size="md" /> : null}

          {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}

          {profile.prompts.map((p) => (
            <PromptCard key={p.id} promptAnswer={toPromptCardData(p)} />
          ))}

          <View style={styles.safetyRow}>
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.safetyButton}
              onPress={() => setReportOpen(true)}
              accessibilityLabel="Report"
            >
              <Text style={styles.safetyText}>Report</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.safetyButton}
              onPress={handleBlock}
              accessibilityLabel="Block"
            >
              <Text style={[styles.safetyText, styles.safetyDanger]}>Block</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      <ReportModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        onReported={() => {
          setReportOpen(false);
          emitUserBlocked(profile.id);
          navigation.goBack();
        }}
        targetUserId={profile.id}
        targetUserName={profile.displayName}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingBottom: SPACING.xl },
  center: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  message: { fontSize: FONT_SIZES.lg, color: COLORS.textPrimary, textAlign: 'center' },
  button: {
    marginTop: SPACING.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
  },
  buttonText: { color: COLORS.textPrimary, fontWeight: '600' },
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE * 1.2 },
  body: { padding: SPACING.md },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', marginBottom: SPACING.sm },
  name: { fontSize: FONT_SIZES.xxl, fontWeight: '700', color: COLORS.textPrimary },
  age: { fontSize: FONT_SIZES.xl, color: COLORS.textSecondary },
  verifiedBadge: {
    marginLeft: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: COLORS.primary + '30',
  },
  verifiedText: { fontSize: FONT_SIZES.xs, color: COLORS.primary, fontWeight: '600' },
  bio: { fontSize: FONT_SIZES.md, color: COLORS.textPrimary, marginVertical: SPACING.md },
  safetyRow: { flexDirection: 'row', justifyContent: 'center', marginTop: SPACING.lg },
  safetyButton: { paddingVertical: SPACING.sm, paddingHorizontal: SPACING.lg },
  safetyText: { fontSize: FONT_SIZES.md, color: COLORS.textSecondary },
  safetyDanger: { color: COLORS.error },
});

export default PublicProfileScreen;
