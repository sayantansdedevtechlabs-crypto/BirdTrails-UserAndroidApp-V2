import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  StatusBar,
  Alert,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  indigo: '#4338CA',
};

/* ---------- helpers ---------- */
const useReduceMotion = () => {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    // .catch: Android can reject with "current activity is null" if the Activity isn't attached yet
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => mounted && setReduce(v))
      .catch(() => {});
    return () => { mounted = false; };
  }, []);
  return reduce;
};

const FadeUp = ({ delay = 0, reduce, style, children }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: 500, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const PressScale = ({ onPress, style, children, label }) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(s, { toValue: x, useNativeDriver: true, speed: 30, bounciness: 5 }).start();
  return (
    <Pressable onPress={onPress} onPressIn={() => to(0.98)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

const METHODS = [
  {
    key: 'point',
    name: 'Point Count',
    route: 'PointCount',
    icon: 'target',
    tint: '#E0E7FF',
    color: '#3730A3',
    accent: COLORS.indigo,
    sub: '10 Minutes • Stationary',
    desc: 'Stand at a fixed point. Record all birds seen or heard within a 10m radius.',
    chips: [
      { icon: 'timer-sand', text: '10 min' },
      { icon: 'map-marker-radius-outline', text: '10 m radius' },
    ],
  },
  {
    key: 'total',
    name: 'Total Count',
    route: 'TotalCount',
    icon: 'walk',
    tint: '#D1FAE5',
    color: '#047857',
    accent: COLORS.primary,
    sub: '30 Minutes • Transect',
    desc: 'Walk a specific path. Record all individuals. The app will track your route automatically.',
    chips: [
      { icon: 'timer-sand', text: '30 min' },
      { icon: 'routes', text: 'Route tracked' },
    ],
  },
];

const CensusSetupScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  // Function to trigger the confirmation alert
  const handleStartCensus = (censusName, routeName) => {
    Alert.alert(
      `Start ${censusName}`,
      `Are you sure you want to start the ${censusName}? The counting session will begin immediately.`,
      [
        {
          text: 'Go Back',
          style: 'cancel',
        },
        {
          text: 'Proceed',
          onPress: () => navigation.navigate(routeName),
        },
      ],
      { cancelable: true }
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
      >
        {/* HEADER */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <MaterialCommunityIcons name="chart-bar" size={190} color="rgba(255,255,255,0.05)" style={styles.watermark} />
          <View style={styles.navBar}>
            <Pressable
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={8}
              android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}
            >
              <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
            </Pressable>
            <View style={{ width: 44 }} />
          </View>
          <Text style={styles.kicker}>Scientific survey</Text>
          <Text style={styles.headerTitle} accessibilityRole="header">Census Mode</Text>
          <Text style={styles.headerSub}>Please select the methodology for your scientific census session.</Text>
        </View>

        <View style={styles.body}>
          {/* PROTOCOL REMINDER */}
          <FadeUp reduce={reduce} delay={80}>
            <View style={styles.noticeCard}>
              <View style={styles.noticeIcon}>
                <MaterialCommunityIcons name="clipboard-check-outline" size={24} color="#92400E" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.noticeTitle}>Follow the protocol</Text>
                <Text style={styles.noticeText}>The session starts as soon as you confirm, so pick your spot or path first.</Text>
              </View>
            </View>
          </FadeUp>

          {/* METHOD CARDS */}
          {METHODS.map((m, i) => (
            <FadeUp key={m.key} reduce={reduce} delay={180 + i * 110}>
              <PressScale
                label={`${m.name}. ${m.sub}. ${m.desc}`}
                onPress={() => handleStartCensus(m.name, m.route)}
                style={styles.card}
              >
                <MaterialCommunityIcons name={m.icon} size={150} color={`${m.accent}12`} style={styles.cardWatermark} />

                <View style={styles.cardHeader}>
                  <View style={[styles.iconCircle, { backgroundColor: m.tint }]}>
                    <MaterialCommunityIcons name={m.icon} size={28} color={m.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{m.name}</Text>
                    <Text style={[styles.cardSub, { color: m.accent }]}>{m.sub}</Text>
                  </View>
                </View>

                <Text style={styles.cardDescription}>{m.desc}</Text>

                <View style={styles.cardFooter}>
                  <View style={styles.chipRow}>
                    {m.chips.map((c) => (
                      <View key={c.text} style={styles.chip}>
                        <MaterialCommunityIcons name={c.icon} size={14} color="#4B5563" />
                        <Text style={styles.chipText}>{c.text}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={[styles.goBtn, { backgroundColor: m.accent }]}>
                    <Text style={styles.goText}>Start</Text>
                    <MaterialCommunityIcons name="arrow-right" size={16} color="#fff" />
                  </View>
                </View>
              </PressScale>
            </FadeUp>
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 66, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -40, top: 30 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  kicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  headerTitle: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.7, marginTop: 2 },
  headerSub: { fontSize: 15, color: 'rgba(255,255,255,0.78)', marginTop: 5, lineHeight: 22 },

  body: { paddingHorizontal: 20 },

  /* notice */
  noticeCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#FEF3C7', borderColor: '#FDE68A', borderWidth: 1.5, padding: 16, borderRadius: 24, marginTop: -40, marginBottom: 18, elevation: 5, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  noticeIcon: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#FDE68A', justifyContent: 'center', alignItems: 'center' },
  noticeTitle: { fontSize: 16, fontWeight: '800', color: '#92400E' },
  noticeText: { fontSize: 13.5, color: '#4B5563', marginTop: 2, lineHeight: 19 },

  /* method cards */
  card: { backgroundColor: '#fff', borderRadius: 28, padding: 22, marginBottom: 16, borderWidth: 1, borderColor: '#E5EDE6', overflow: 'hidden', elevation: 3, shadowColor: '#06180F', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  cardWatermark: { position: 'absolute', right: -20, top: -10 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 14 },
  iconCircle: { width: 54, height: 54, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { fontSize: 21, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.4 },
  cardSub: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  cardDescription: { fontSize: 14.5, color: COLORS.muted, lineHeight: 22, marginBottom: 18 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EEF2EE', paddingTop: 14, gap: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F1', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  chipText: { fontSize: 12.5, color: '#4B5563', marginLeft: 6, fontWeight: '700' },
  goBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  goText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});

export default CensusSetupScreen;