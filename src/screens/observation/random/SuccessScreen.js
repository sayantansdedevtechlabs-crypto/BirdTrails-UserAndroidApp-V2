import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { CommonActions } from '@react-navigation/native';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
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
    <Pressable onPress={onPress} onPressIn={() => to(0.97)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
};

/* One-shot confetti burst around the check */
const PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2 + (i % 2 ? 0.2 : 0);
  return {
    dx: Math.cos(angle) * (86 + (i % 3) * 16),
    dy: Math.sin(angle) * (86 + (i % 3) * 16),
    size: 6 + (i % 3) * 2,
    color: [COLORS.sun, '#BBF7D0', '#86EFAC', '#FDE68A'][i % 4],
    round: i % 3 !== 0,
  };
});

const Burst = ({ reduce }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    Animated.timing(v, { toValue: 1, duration: 900, delay: 350, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, v]);
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={styles.burstWrap}>
      {PARTICLES.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            width: p.size,
            height: p.size,
            borderRadius: p.round ? p.size / 2 : 2,
            backgroundColor: p.color,
            opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
            transform: [
              { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
              { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy] }) },
              { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${i % 2 ? 180 : -180}deg`] }) },
              { scale: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.1, 0.7] }) },
            ],
          }}
        />
      ))}
    </View>
  );
};

/* Soft ring that expands and fades behind the check */
const Ring = ({ reduce, delay = 0 }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration: 2200, delay, easing: Easing.out(Easing.quad), useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, delay, v]);
  if (reduce) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
        },
      ]}
    />
  );
};

const SuccessScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  // Check badge pops in with a spring
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { pop.setValue(1); return; }
    Animated.spring(pop, { toValue: 1, delay: 150, friction: 5, tension: 70, useNativeDriver: true }).start();
  }, [reduce, pop]);

  // ➤ NAVIGATION RESET LOGIC
  const handleGoHome = () => {
    // This wipes the stack and starts fresh at the Main App
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'MainApp' }],
      })
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HERO */}
      <View style={[styles.hero, { paddingTop: insets.top + 24 }]}>
        <MaterialCommunityIcons name="bird" size={260} color="rgba(255,255,255,0.05)" style={styles.watermark} />
        <MaterialCommunityIcons name="feather" size={120} color="rgba(255,255,255,0.04)" style={styles.watermarkSmall} />

        <View style={styles.badgeArea}>
          <Ring reduce={reduce} />
          <Ring reduce={reduce} delay={1100} />
          <Burst reduce={reduce} />
          <Animated.View
            style={[
              styles.badgeOuter,
              { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] },
            ]}
          >
            <View style={styles.badgeInner}>
              <MaterialCommunityIcons name="check-bold" size={52} color="#fff" />
            </View>
          </Animated.View>
        </View>

        <FadeUp reduce={reduce} delay={300} style={styles.heroText}>
          <Text style={styles.kicker}>All done</Text>
          <Text style={styles.title} accessibilityRole="header">Observation Logged!</Text>
          <Text style={styles.subtitle}>Thank you for contributing to wetland conservation.</Text>
        </FadeUp>
      </View>

      {/* ACTIONS */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
        <FadeUp reduce={reduce} delay={500}>
          <View style={styles.noteCard}>
            <View style={styles.noteIcon}>
              <MaterialCommunityIcons name="heart-outline" size={22} color={COLORS.primary} />
            </View>
            <Text style={styles.noteText}>Every sighting helps build a clearer picture of the birds of the East Kolkata Wetlands.</Text>
          </View>
        </FadeUp>

        <FadeUp reduce={reduce} delay={650}>
          <PressScale label="Back to Home" onPress={handleGoHome} style={styles.button}>
            <MaterialCommunityIcons name="home-outline" size={22} color="#fff" />
            <Text style={styles.buttonText}>Back to Home</Text>
          </PressScale>
        </FadeUp>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* hero */
  hero: { flex: 1, backgroundColor: COLORS.deep, paddingHorizontal: 28, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  watermark: { position: 'absolute', right: -60, top: 70 },
  watermarkSmall: { position: 'absolute', left: -24, bottom: 40 },

  badgeArea: { width: 120, height: 120, justifyContent: 'center', alignItems: 'center', marginBottom: 34 },
  ring: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 2, borderColor: '#86EFAC' },
  burstWrap: { position: 'absolute', width: 1, height: 1, justifyContent: 'center', alignItems: 'center' },
  badgeOuter: { width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(134,239,172,0.18)', justifyContent: 'center', alignItems: 'center' },
  badgeInner: { width: 92, height: 92, borderRadius: 46, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.35)', elevation: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },

  heroText: { alignItems: 'center' },
  kicker: { color: COLORS.sun, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontSize: 32, fontWeight: '800', color: '#fff', letterSpacing: -0.8, marginTop: 6, textAlign: 'center' },
  subtitle: { fontSize: 16, color: 'rgba(255,255,255,0.78)', textAlign: 'center', lineHeight: 24, marginTop: 10, maxWidth: 300 },

  /* bottom */
  bottom: { paddingHorizontal: 20, paddingTop: 22 },
  noteCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#E5EDE6', elevation: 2, shadowColor: '#06180F', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  noteIcon: { width: 44, height: 44, borderRadius: 15, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  noteText: { flex: 1, fontSize: 13.5, color: '#4B5563', lineHeight: 20 },
  button: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.primary, height: 58, borderRadius: 999, alignItems: 'center', justifyContent: 'center', elevation: 5, shadowColor: COLORS.primary, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

export default SuccessScreen;