import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Pressable,
  StatusBar,
  ScrollView,
  Modal,
  Animated,
  Easing,
  AccessibilityInfo,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const COLORS = {
  primary: '#387C44',
  primaryDark: '#1F4D2B',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  sheet: '#F7FBF7',
  sun: '#F2C14E',
  text: '#1F2937',
  muted: '#6B7280',
};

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

/* Fades and slides content up when the screen opens */
const FadeUp = ({ delay = 0, reduce, style, children }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: 650, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

/* Buttons that shrink slightly when pressed */
const PressScale = ({ onPress, style, children, label }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 6 }).start();
  return (
    <Pressable onPress={onPress} onPressIn={() => to(0.97)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

/* Soft dark fade built from stacked bands (no gradient library needed) */
const BottomFade = () => (
  <View pointerEvents="none" style={styles.fadeWrap}>
    {Array.from({ length: 12 }).map((_, i) => (
      <View key={i} style={{ flex: 1, backgroundColor: `rgba(11,31,20,${(((i + 1) / 12) ** 1.6 * 0.88).toFixed(3)})` }} />
    ))}
  </View>
);

const FEATURES = [
  { icon: 'bird', title: 'Browse', text: 'Browse 125+ wetland bird species', tint: '#DCFCE7', color: '#15803D' },
  { icon: 'camera-outline', title: 'Log', text: 'Log sightings with photos', tint: '#E0F2FE', color: '#0369A1' },
  { icon: 'map-marker-radius-outline', title: 'Count', text: 'Join scientific bird census', tint: '#FEF3C7', color: '#B45309' },
  { icon: 'book-open-page-variant-outline', title: 'Learn', text: 'Learn from ornithology experts', tint: '#EDE9FE', color: '#6D28D9' },
];

const InfoRow = ({ icon, heading, children }) => (
  <View style={styles.infoSection}>
    <View style={styles.infoIcon}>
      <MaterialCommunityIcons name={icon} size={20} color={COLORS.primary} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={styles.sectionHeading}>{heading}</Text>
      <Text style={styles.sectionBody}>{children}</Text>
    </View>
  </View>
);

const LandingScreen = ({ navigation }) => {
  const [isInfoModalVisible, setIsInfoModalVisible] = useState(false);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const heroHeight = Math.round(Math.min(height * 0.48, 460));
  const cardWidth = (width - 40 - 12) / 2;

  // Slow zoom on the hero photo
  const zoom = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduce) { zoom.setValue(1); return undefined; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(zoom, { toValue: 1.09, duration: 14000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(zoom, { toValue: 1, duration: 14000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, zoom]);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        {/* HERO */}
        <View style={[styles.hero, { height: heroHeight }]}>
          <Animated.Image
            source={require('../../assets/welcome2.png')}
            style={[styles.heroImage, { transform: [{ scale: zoom }] }]}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
          <View pointerEvents="none" style={styles.heroTint} />
          <BottomFade />

          <Pressable
            style={[styles.infoButton, { top: insets.top + 12 }]}
            onPress={() => setIsInfoModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="About BirdTrails"
            hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}
          >
            <MaterialCommunityIcons name="information-outline" size={24} color="#fff" />
          </Pressable>

          <FadeUp reduce={reduce} delay={150} style={styles.heroText}>
            <View style={styles.locationPill}>
              <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.sun} />
              <Text style={styles.locationText}>East Kolkata Wetlands</Text>
            </View>
            <Text style={styles.title}>BirdTrails</Text>
            <Text style={styles.tagline}>Spot, log and count the birds of the wetlands.</Text>
          </FadeUp>
        </View>

        {/* SHEET */}
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <FadeUp reduce={reduce} delay={300}>
            <Text style={styles.sheetTitle}>Everything you need in the field</Text>
          </FadeUp>

          <View style={styles.grid}>
            {FEATURES.map((f, i) => (
              <FadeUp key={f.icon} reduce={reduce} delay={380 + i * 90} style={[styles.card, { width: cardWidth }]}>
                <View style={[styles.cardIcon, { backgroundColor: f.tint }]}>
                  <MaterialCommunityIcons name={f.icon} size={24} color={f.color} />
                </View>
                <Text style={styles.cardTitle}>{f.title}</Text>
                <Text style={styles.cardText}>{f.text}</Text>
              </FadeUp>
            ))}
          </View>

          <FadeUp reduce={reduce} delay={780} style={styles.footer}>
            <PressScale label="Get started" onPress={() => navigation.navigate('GetStarted')} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Get Started</Text>
              <MaterialCommunityIcons name="arrow-right" size={20} color="#fff" />
            </PressScale>

            <PressScale label="Log in" onPress={() => navigation.navigate('Login')} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>I already have an account</Text>
            </PressScale>
          </FadeUp>
        </View>
      </ScrollView>

      {/* Developer & NGO information */}
      <Modal
        visible={isInfoModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setIsInfoModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsInfoModalVisible(false)} accessibilityLabel="Close" />
          <View style={[styles.modalContent, { maxHeight: height * 0.82, paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.modalDragHandle} />

            <Pressable style={styles.closeModalBtn} onPress={() => setIsInfoModalVisible(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <MaterialCommunityIcons name="close-circle" size={30} color="#9CA3AF" />
            </Pressable>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
              <View style={styles.modalHeaderBox}>
                <View style={styles.modalIconCircle}>
                  <MaterialCommunityIcons name="shield-check" size={32} color={COLORS.primary} />
                </View>
                <Text style={styles.modalTitle}>About BirdTrails</Text>
                <Text style={styles.modalSubTitle}>East Kolkata Wetlands Biodiversity Initiative</Text>
              </View>

              <InfoRow icon="leaf" heading="Client & Partner NGO">
                Developed for <Text style={styles.highlightText}>Nature Environment and Wildlife Society (NEWS), Kolkata</Text>, an environmental organization dedicated to wildlife conservation, ecology preservation, and wetland protection.
              </InfoRow>

              <InfoRow icon="code-braces" heading="Lead Developer">
                Architected and built by <Text style={styles.highlightText}>Sayantan Banerjee</Text>, Software Engineer & AI Researcher, Founder <Text style={styles.highlightText}>DevTechLabs</Text>
              </InfoRow>

              <InfoRow icon="tag-outline" heading="App Version">
                v1.0.2
              </InfoRow>
            </ScrollView>

            <Pressable style={styles.modalDismissBtn} onPress={() => setIsInfoModalVisible(false)} accessibilityRole="button" android_ripple={{ color: 'rgba(255,255,255,0.25)' }}>
              <Text style={styles.modalDismissText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.deep },
  scrollContainer: { flexGrow: 1 },

  /* hero */
  hero: { width: '100%', overflow: 'hidden', backgroundColor: COLORS.deep },
  heroImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  heroTint: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(11,31,20,0.28)' },
  fadeWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' },
  infoButton: {
    position: 'absolute',
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroText: { position: 'absolute', left: 24, right: 24, bottom: 56 },
  locationPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    marginBottom: 14,
  },
  locationText: { color: '#fff', fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
  title: { fontSize: 46, fontWeight: '800', color: '#fff', letterSpacing: -1.2, lineHeight: 50 },
  tagline: { marginTop: 6, fontSize: 16, color: 'rgba(255,255,255,0.88)', lineHeight: 22, fontWeight: '500' },

  /* sheet */
  sheet: {
    flexGrow: 1,
    marginTop: -34,
    backgroundColor: COLORS.sheet,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingHorizontal: 20,
    paddingTop: 28,
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5EDE6',
    elevation: 2,
    shadowColor: '#06180F',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  cardIcon: { width: 46, height: 46, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.deep, marginBottom: 4 },
  cardText: { fontSize: 13, color: COLORS.muted, lineHeight: 18, fontWeight: '500' },

  footer: { marginTop: 'auto', paddingTop: 28, gap: 12 },
  primaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.primary,
    elevation: 6,
    shadowColor: COLORS.primary,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  primaryButtonText: { color: '#fff', fontSize: 17, fontWeight: '800', letterSpacing: 0.2 },
  secondaryButton: {
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: 'transparent',
  },
  secondaryButtonText: { color: COLORS.primary, fontSize: 16, fontWeight: '700' },

  /* modal */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 22,
    paddingTop: 14,
  },
  modalDragHandle: { width: 44, height: 5, backgroundColor: '#E5E7EB', borderRadius: 3, alignSelf: 'center', marginBottom: 14 },
  closeModalBtn: { position: 'absolute', top: 18, right: 18, zIndex: 10 },
  modalHeaderBox: { alignItems: 'center', marginBottom: 20, marginTop: 4 },
  modalIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.mint,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#111827', letterSpacing: -0.3 },
  modalSubTitle: { fontSize: 13, color: COLORS.muted, marginTop: 3, fontWeight: '600', textAlign: 'center' },
  infoSection: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
    backgroundColor: '#F9FAFB',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  infoIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center' },
  sectionHeading: { fontSize: 14, fontWeight: '800', color: '#111827', marginBottom: 4 },
  sectionBody: { fontSize: 13, color: '#4B5563', lineHeight: 20 },
  highlightText: { fontWeight: '800', color: '#166534' },
  modalDismissBtn: {
    backgroundColor: COLORS.primary,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  modalDismissText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});

export default LandingScreen;