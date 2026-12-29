import React, { useState, useContext, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  StatusBar,
  Image,
  Platform,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import { CommonActions } from '@react-navigation/native';
import { ObservationContext } from '../../../context/ObservationContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';

// Supabase Storage configuration for wizard / database images
const SUPABASE_URL = 'https://qdnmqhcbciwmegjsfifw.supabase.co';
const BUCKET_NAME = 'bird_images';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
};

const QUICK_COUNTS = [1, 2, 5, 10, 20, 50];

/* ---------- helpers ---------- */
const useReduceMotion = () => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => mounted && setReduce(v));
    return () => { mounted = false; };
  }, []);
  return reduce;
};

const FadeUp = ({ delay = 0, reduce, style, children }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: 450, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const PressScale = ({ onPress, style, children, label, disabled }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Pressable onPress={onPress} disabled={disabled} onPressIn={() => to(0.97)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

/* Photo with a placeholder icon (replaces the old placeholder-image web link) */
const BirdThumb = ({ source, style }) => {
  const [failed, setFailed] = useState(false);
  if (!source || failed) {
    return (
      <View style={[style, { backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' }]}>
        <MaterialCommunityIcons name="bird" size={30} color="rgba(255,255,255,0.75)" />
      </View>
    );
  }
  return <Image source={source} style={style} onError={() => setFailed(true)} />;
};

/* Text field with an icon and a green highlight while you type */
const Field = ({ icon, label, value, onChangeText, placeholder, multiline }) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginTop: 16 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputWrap, focused && styles.inputWrapFocused, multiline && { alignItems: 'flex-start' }]}>
        <MaterialCommunityIcons name={icon} size={22} color={focused ? COLORS.primary : '#9CA3AF'} style={multiline ? { marginTop: 14 } : null} />
        <TextInput
          style={[styles.input, multiline && styles.textArea]}
          placeholder={placeholder}
          placeholderTextColor="#9CA3AF"
          value={value}
          onChangeText={onChangeText}
          multiline={multiline}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel={label}
        />
      </View>
    </View>
  );
};

const AddDetailsScreen = ({ route, navigation }) => {
  const { bird } = route.params;
  const { addObservation } = useContext(ObservationContext);
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [count, setCount] = useState('1');
  const [flora, setFlora] = useState('');
  const [waterBody, setWaterBody] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [customPhotoUri, setCustomPhotoUri] = useState(null);
  const [photoSheet, setPhotoSheet] = useState(false);

  // Robust image resolver for Supabase and local schemas (returns null when the bird has no photo)
  const getBirdImageUri = (birdObj) => {
    if (!birdObj) return null;

    // 1. photos JSONB array from the main 'birds' table
    if (birdObj.photos && Array.isArray(birdObj.photos) && birdObj.photos.length > 0) {
      const firstPhoto = birdObj.photos[0];
      const photoUrl = typeof firstPhoto === 'string' ? firstPhoto : firstPhoto && firstPhoto.url;
      if (photoUrl) return { uri: photoUrl };
    }
    // 2. direct image_url field
    if (birdObj.image_url) return { uri: birdObj.image_url };
    // 3. image_name from the Supabase storage bucket
    if (birdObj.image_name) return { uri: `${SUPABASE_URL}/storage/v1/object/public/${BUCKET_NAME}/${String(birdObj.image_name).trim()}` };
    // 4. local image or thumbnail
    if (birdObj.image) return typeof birdObj.image === 'string' && birdObj.image.startsWith('http') ? { uri: birdObj.image } : birdObj.image;
    if (birdObj.thumbnail) return typeof birdObj.thumbnail === 'string' && birdObj.thumbnail.startsWith('http') ? { uri: birdObj.thumbnail } : birdObj.thumbnail;
    return null;
  };

  const birdPhoto = getBirdImageUri(bird);

  /* ---------- photo ---------- */
  const handlePicked = (result, what) => {
    if (result.didCancel) return;
    if (result.errorCode) {
      Alert.alert('Could not open ' + what, result.errorMessage || 'Please check the app permissions and try again.');
      return;
    }
    if (result.assets && result.assets[0]) setCustomPhotoUri(result.assets[0].uri);
  };

  const pickCamera = async () => {
    setPhotoSheet(false);
    handlePicked(await launchCamera({ mediaType: 'photo', quality: 0.8 }), 'the camera');
  };
  const pickGallery = async () => {
    setPhotoSheet(false);
    handlePicked(await launchImageLibrary({ mediaType: 'photo', quality: 0.8 }), 'the gallery');
  };

  /* ---------- count ---------- */
  const countNum = parseInt(count, 10) || 0;
  const changeCount = (delta) => setCount(String(Math.max(1, Math.min(9999, countNum + delta))));
  const onCountText = (t) => setCount(t.replace(/[^0-9]/g, '').slice(0, 4));
  const onCountBlur = () => { if (!parseInt(count, 10)) setCount('1'); };

  /* ---------- submit ---------- */
  const handleSubmit = () => {
    if (loading) return;
    setLoading(true);
    setLoadingStep('Getting your location…');

    Geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        saveAndExit(latitude, longitude);
      },
      (error) => {
        console.log('GPS Error:', error);
        Alert.alert('GPS Failed', 'Could not fetch location. Saving entry without coordinates.', [{ text: 'OK', onPress: () => saveAndExit(0, 0) }], { cancelable: false });
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 }
    );
  };

  const saveAndExit = async (latitude, longitude) => {
    setLoadingStep('Saving…');
    const newLog = {
      id: Date.now().toString(),
      type: 'random',
      birdId: bird.id,
      birdName: bird.common_name,
      birdSci: bird.scientific_name,
      birdImage: customPhotoUri ? { uri: customPhotoUri } : birdPhoto,
      count: parseInt(count, 10) || 1,
      flora,
      waterBody,
      notes,
      timestamp: new Date().toISOString(),
      lat: latitude,
      lng: longitude,
      locationName: waterBody ? `Near ${waterBody}` : 'East Kolkata Wetlands',
      isSynced: false,
      isCustom: bird.isCustom || false,
    };

    try {
      await addObservation(newLog);
    } catch (e) {
      console.error('Could not save observation:', e);
      setLoading(false);
      Alert.alert('Could not save', 'Something went wrong while saving your observation. Please try again.');
      return;
    }
    setLoading(false);

    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'MainApp', params: { screen: 'Logs' } }],
      })
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <MaterialCommunityIcons name="pencil-plus-outline" size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />
        <View style={styles.headerTop}>
          <Pressable onPress={() => navigation.goBack()} disabled={loading} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
            <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
          </Pressable>
          <View style={styles.progressRow} accessibilityLabel="Step 2 of 2">
            <View style={[styles.segment, styles.segmentOn]} />
            <View style={[styles.segment, styles.segmentCurrent]} />
          </View>
          <View style={{ width: 44 }} />
        </View>
        <Text style={styles.kicker}>Step 2 of 2</Text>
        <Text style={styles.title}>Add details</Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* BIRD CARD */}
          <FadeUp reduce={reduce} delay={60}>
            <View style={styles.birdCard}>
              <BirdThumb source={customPhotoUri ? { uri: customPhotoUri } : birdPhoto} style={styles.birdImage} />
              <View style={styles.birdInfo}>
                <Text style={styles.birdName} numberOfLines={2}>{bird.common_name}</Text>
                {bird.scientific_name ? <Text style={styles.birdSci} numberOfLines={1}>{bird.scientific_name}</Text> : null}
                {bird.isCustom ? (
                  <View style={styles.customChip}>
                    <MaterialCommunityIcons name="help-circle-outline" size={13} color="#B45309" />
                    <Text style={styles.customChipText}>Custom entry</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.checkCircle}>
                <MaterialCommunityIcons name="check" size={20} color="#fff" />
              </View>
            </View>
          </FadeUp>

          {/* PHOTO (for unknown / custom birds) */}
          {bird.isCustom ? (
            <FadeUp reduce={reduce} delay={120}>
              {customPhotoUri ? (
                <View style={styles.photoFilled}>
                  <Image source={{ uri: customPhotoUri }} style={styles.capturedPhoto} />
                  <View style={styles.photoActions}>
                    <Pressable style={styles.photoActionBtn} onPress={() => setPhotoSheet(true)} accessibilityRole="button" accessibilityLabel="Retake or change photo">
                      <MaterialCommunityIcons name="camera-retake-outline" size={18} color="#fff" />
                      <Text style={styles.photoActionText}>Change</Text>
                    </Pressable>
                    <Pressable style={[styles.photoActionBtn, { backgroundColor: 'rgba(220,38,38,0.85)' }]} onPress={() => setCustomPhotoUri(null)} accessibilityRole="button" accessibilityLabel="Remove photo">
                      <MaterialCommunityIcons name="trash-can-outline" size={18} color="#fff" />
                      <Text style={styles.photoActionText}>Remove</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <PressScale label="Attach a bird photo" onPress={() => setPhotoSheet(true)} style={styles.photoPlaceholder}>
                  <View style={styles.photoIcon}>
                    <MaterialCommunityIcons name="camera-plus-outline" size={30} color={COLORS.primary} />
                  </View>
                  <Text style={styles.photoPlaceholderText}>Tap to attach bird photo</Text>
                  <Text style={styles.photoPlaceholderSub}>Optional, but it helps the experts identify it</Text>
                </PressScale>
              )}
            </FadeUp>
          ) : null}

          {/* COUNT */}
          <FadeUp reduce={reduce} delay={180}>
            <Text style={[styles.label, { marginTop: 22 }]}>Count (how many?)</Text>
            <View style={styles.countRow}>
              <Pressable style={[styles.countBtn, countNum <= 1 && { opacity: 0.45 }]} onPress={() => changeCount(-1)} disabled={countNum <= 1} accessibilityRole="button" accessibilityLabel="Decrease count">
                <MaterialCommunityIcons name="minus" size={26} color={COLORS.deep} />
              </Pressable>
              <TextInput
                style={styles.countInput}
                keyboardType="number-pad"
                value={count}
                onChangeText={onCountText}
                onBlur={onCountBlur}
                textAlign="center"
                maxLength={4}
                selectTextOnFocus
                accessibilityLabel="Number of birds"
              />
              <Pressable style={[styles.countBtn, styles.countBtnPlus]} onPress={() => changeCount(1)} accessibilityRole="button" accessibilityLabel="Increase count">
                <MaterialCommunityIcons name="plus" size={26} color="#fff" />
              </Pressable>
            </View>
            <View style={styles.quickRow}>
              {QUICK_COUNTS.map((n) => {
                const active = countNum === n;
                return (
                  <Pressable key={n} style={[styles.quickChip, active && styles.quickChipActive]} onPress={() => setCount(String(n))} accessibilityRole="button" accessibilityLabel={`Set count to ${n}`}>
                    <Text style={[styles.quickText, active && styles.quickTextActive]}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
          </FadeUp>

          {/* DETAILS */}
          <FadeUp reduce={reduce} delay={240}>
            <Field icon="flower-outline" label="Nearby plants" placeholder="e.g., Water hyacinth..." value={flora} onChangeText={setFlora} />
            <Field icon="water-outline" label="Nearby habitat description" placeholder="e.g., Shallow pond..." value={waterBody} onChangeText={setWaterBody} />
            <Field icon="note-text-outline" label="Notes" placeholder="Behavior, flock size, etc..." value={notes} onChangeText={setNotes} multiline />

            <View style={styles.gpsNote}>
              <MaterialCommunityIcons name="crosshairs-gps" size={18} color={COLORS.primary} />
              <Text style={styles.gpsNoteText}>Your GPS location is saved automatically when you submit.</Text>
            </View>
          </FadeUp>

          <View style={{ height: 24 }} />
        </ScrollView>

        {/* FOOTER */}
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>Logging</Text>
            <Text style={styles.summaryValue} numberOfLines={1}>{(parseInt(count, 10) || 1)} × {bird.common_name}</Text>
          </View>
          <Pressable
            style={[styles.submitButton, loading && styles.submitDisabled]}
            onPress={handleSubmit}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Submit observation"
          >
            {loading ? (
              <>
                <ActivityIndicator color="#fff" />
                <Text style={styles.submitText}>{loadingStep}</Text>
              </>
            ) : (
              <>
                <MaterialCommunityIcons name="check-circle-outline" size={20} color="#fff" />
                <Text style={styles.submitText}>Submit</Text>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* PHOTO SOURCE SHEET */}
      <Modal visible={photoSheet} transparent animationType="slide" onRequestClose={() => setPhotoSheet(false)} statusBarTranslucent>
        <View style={styles.sheetOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPhotoSheet(false)} accessibilityLabel="Close" />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Attach photo</Text>
            <Text style={styles.sheetSub}>Take a new photo or choose from your gallery.</Text>
            <Pressable style={styles.sheetOption} onPress={pickCamera} accessibilityRole="button" android_ripple={{ color: 'rgba(56,124,68,0.12)' }}>
              <View style={[styles.sheetIcon, { backgroundColor: COLORS.mint }]}><MaterialCommunityIcons name="camera-outline" size={24} color={COLORS.primary} /></View>
              <Text style={styles.sheetOptionText}>Open camera</Text>
              <MaterialCommunityIcons name="chevron-right" size={22} color="#9CA3AF" />
            </Pressable>
            <Pressable style={styles.sheetOption} onPress={pickGallery} accessibilityRole="button" android_ripple={{ color: 'rgba(29,78,216,0.1)' }}>
              <View style={[styles.sheetIcon, { backgroundColor: '#DBEAFE' }]}><MaterialCommunityIcons name="image-multiple-outline" size={24} color="#1D4ED8" /></View>
              <Text style={styles.sheetOptionText}>Choose from gallery</Text>
              <MaterialCommunityIcons name="chevron-right" size={22} color="#9CA3AF" />
            </Pressable>
            <Pressable style={styles.sheetCancel} onPress={() => setPhotoSheet(false)} accessibilityRole="button">
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 24, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -30, top: 20 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  segment: { width: 26, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)' },
  segmentOn: { backgroundColor: 'rgba(183,228,199,0.9)' },
  segmentCurrent: { width: 38, backgroundColor: COLORS.sun },
  kicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  title: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, marginTop: 2 },

  content: { padding: 20 },

  /* bird card */
  birdCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 14, borderRadius: 24, borderWidth: 1.5, borderColor: COLORS.primary, elevation: 3, shadowColor: '#06180F', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  birdImage: { width: 68, height: 68, borderRadius: 22, marginRight: 14, backgroundColor: '#E5E7EB' },
  birdInfo: { flex: 1 },
  birdName: { fontSize: 19, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3 },
  birdSci: { fontSize: 13.5, color: COLORS.muted, fontStyle: 'italic', marginTop: 2 },
  customChip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, backgroundColor: '#FEF3C7', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, marginTop: 7 },
  customChipText: { fontSize: 11.5, fontWeight: '800', color: '#B45309' },
  checkCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', marginLeft: 8 },

  /* photo */
  photoPlaceholder: { alignItems: 'center', marginTop: 16, paddingVertical: 24, backgroundColor: '#fff', borderRadius: 24, borderWidth: 2, borderColor: '#C9DCCB', borderStyle: 'dashed' },
  photoIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  photoPlaceholderText: { fontSize: 15.5, color: COLORS.deep, fontWeight: '800' },
  photoPlaceholderSub: { marginTop: 3, fontSize: 13, color: COLORS.muted, textAlign: 'center', paddingHorizontal: 20 },
  photoFilled: { height: 200, marginTop: 16, borderRadius: 24, overflow: 'hidden', backgroundColor: '#E5E7EB' },
  capturedPhoto: { width: '100%', height: '100%', resizeMode: 'cover' },
  photoActions: { position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', gap: 8 },
  photoActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(11,31,20,0.75)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  photoActionText: { color: '#fff', fontSize: 12.5, fontWeight: '800' },

  /* count */
  label: { fontSize: 14, fontWeight: '800', color: '#374151', marginBottom: 8 },
  countRow: { flexDirection: 'row', alignItems: 'center' },
  countBtn: { width: 58, height: 58, backgroundColor: '#fff', borderRadius: 20, justifyContent: 'center', alignItems: 'center', borderWidth: 1.5, borderColor: '#DCE8DE' },
  countBtnPlus: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  countInput: { flex: 1, marginHorizontal: 12, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#DCE8DE', borderRadius: 20, height: 58, fontSize: 26, fontWeight: '800', color: COLORS.deep },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  quickChip: { minWidth: 48, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#DCE8DE', alignItems: 'center' },
  quickChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  quickText: { fontSize: 14, fontWeight: '800', color: '#374151' },
  quickTextActive: { color: '#fff' },

  /* fields */
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#DCE8DE', borderRadius: 18, paddingHorizontal: 14 },
  inputWrapFocused: { borderColor: COLORS.primary, backgroundColor: '#FAFFFA' },
  input: { flex: 1, fontSize: 16, color: COLORS.deep, paddingVertical: 14 },
  textArea: { minHeight: 110, textAlignVertical: 'top' },
  gpsNote: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, backgroundColor: COLORS.mint, padding: 14, borderRadius: 18 },
  gpsNoteText: { flex: 1, fontSize: 13.5, color: '#166534', fontWeight: '600', lineHeight: 19 },

  /* footer */
  footer: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 14, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, elevation: 14, shadowColor: '#06180F', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: -4 } },
  summary: { flex: 1 },
  summaryLabel: { fontSize: 12, color: COLORS.muted, fontWeight: '700' },
  summaryValue: { fontSize: 15.5, fontWeight: '800', color: COLORS.deep, marginTop: 1 },
  submitButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 28, height: 54, paddingHorizontal: 26, minWidth: 140, elevation: 4 },
  submitDisabled: { backgroundColor: '#7DA987' },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  /* photo sheet */
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 22, paddingTop: 14 },
  sheetHandle: { width: 44, height: 5, backgroundColor: '#E5E7EB', borderRadius: 3, alignSelf: 'center', marginBottom: 16 },
  sheetTitle: { fontSize: 21, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3 },
  sheetSub: { fontSize: 14, color: COLORS.muted, marginTop: 4, marginBottom: 16 },
  sheetOption: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 18, backgroundColor: COLORS.page, marginBottom: 10, overflow: 'hidden' },
  sheetIcon: { width: 46, height: 46, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  sheetOptionText: { flex: 1, fontSize: 16, fontWeight: '800', color: COLORS.deep },
  sheetCancel: { height: 50, borderRadius: 25, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  sheetCancelText: { fontSize: 15.5, fontWeight: '800', color: '#374151' },
});

export default AddDetailsScreen;