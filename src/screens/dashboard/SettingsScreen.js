import React, { useContext, useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Modal,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthContext';
import { ObservationContext } from '../../context/ObservationContext';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  danger: '#DC2626',
};

/* what each confirmation sheet says */
const CONFIRM = {
  clear_logs: {
    icon: 'database-remove-outline', tint: '#FEF3C7', color: '#B45309',
    title: 'Reset logs?', text: 'This will delete all your local observation history. Your account stays.',
    action: 'Clear logs', actionColor: '#B45309',
  },
  delete_account: {
    icon: 'account-remove-outline', tint: '#FEE2E2', color: COLORS.danger,
    title: 'Delete account?', text: 'This will permanently delete your profile from the database and wipe all local logs. This CANNOT be undone.',
    action: 'Delete forever', actionColor: COLORS.danger,
  },
  logout: {
    icon: 'logout', tint: '#E0E7FF', color: '#4338CA',
    title: 'Log out?', text: 'Are you sure you want to log out?',
    action: 'Log out', actionColor: COLORS.primary,
  },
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

const FadeUp = ({ delay = 0, reduce, style, children }) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: 480, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

const useToast = () => {
  const [toast, setToast] = useState(null);
  const v = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);
  const show = (msg, type = 'success') => {
    clearTimeout(timer.current);
    setToast({ msg, type });
    Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    timer.current = setTimeout(() => {
      Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setToast(null));
    }, 3200);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, v, show };
};

const getInitials = (name) => {
  if (!name) return 'B';
  const parts = name.trim().split(' ');
  let initials = parts[0].charAt(0).toUpperCase();
  if (parts.length > 1) initials += parts[parts.length - 1].charAt(0).toUpperCase();
  return initials;
};

/* One tappable row inside a settings card */
const SettingItem = ({ icon, label, subtext, onPress, tint, color, destructive, badge, disabled, last }) => (
  <Pressable
    style={[styles.item, !last && styles.itemBorder, disabled && { opacity: 0.5 }]}
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={subtext ? `${label}. ${subtext}` : label}
    android_ripple={{ color: destructive ? 'rgba(220,38,38,0.1)' : 'rgba(56,124,68,0.1)' }}
  >
    <View style={[styles.iconBox, { backgroundColor: tint || '#F3F4F6' }]}>
      <MaterialCommunityIcons name={icon} size={22} color={color || '#374151'} />
    </View>
    <View style={styles.textContainer}>
      <Text style={[styles.label, destructive && styles.labelDestructive]}>{label}</Text>
      {subtext ? <Text style={styles.subtext}>{subtext}</Text> : null}
    </View>
    {badge ? (
      <View style={styles.soonPill}><Text style={styles.soonText}>{badge}</Text></View>
    ) : (
      <MaterialCommunityIcons name="chevron-right" size={22} color="#9CA3AF" />
    )}
  </Pressable>
);

const SectionTitle = ({ children, danger }) => (
  <Text style={[styles.sectionHeader, danger && { color: COLORS.danger }]}>{children}</Text>
);

const SettingsScreen = ({ navigation }) => {
  // deleteUser comes from AuthContext
  const { logout, deleteUser, userData } = useContext(AuthContext);
  const { deleteAllLogs } = useContext(ObservationContext);
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { toast, v: toastAnim, show } = useToast();

  const [isDeleting, setIsDeleting] = useState(false); // blocks the screen while the account is deleted
  const [confirm, setConfirm] = useState(null); // 'clear_logs' | 'delete_account' | 'logout'

  const handleConfirm = async () => {
    const type = confirm;
    setConfirm(null);

    if (type === 'clear_logs') {
      // RESET LOGS ONLY
      await deleteAllLogs();
      show('Observation history cleared.');
    } else if (type === 'delete_account') {
      // FULL ACCOUNT DELETION
      setIsDeleting(true);
      try {
        await deleteAllLogs(); // 1. wipe local logs
        await deleteUser(); // 2. AuthContext wipes the database and logs out
      } catch (e) {
        show('Could not connect to the database to delete your account. Try again later.', 'error');
        setIsDeleting(false);
      }
    } else if (type === 'logout') {
      logout();
    }
  };

  const cfg = confirm ? CONFIRM[confirm] : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false} overScrollMode="never">
        {/* HEADER */}
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <MaterialCommunityIcons name="cog-outline" size={200} color="rgba(255,255,255,0.05)" style={styles.watermark} />
          <View style={styles.headerRow}>
            <Pressable onPress={() => navigation.goBack()} disabled={isDeleting} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}
              android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
              <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
            </Pressable>
            <Text style={styles.headerTitle}>Settings</Text>
            <View style={{ width: 44 }} />
          </View>
        </View>

        <View style={styles.body}>
          {/* PROFILE CARD */}
          <FadeUp reduce={reduce} delay={60}>
            <Pressable style={styles.profileCard} onPress={() => navigation.navigate('EditProfile')} disabled={isDeleting}
              accessibilityRole="button" accessibilityLabel="Edit profile" android_ripple={{ color: 'rgba(56,124,68,0.1)' }}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(userData?.full_name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.profileName} numberOfLines={1}>{userData?.full_name || 'Birder'}</Text>
                <Text style={styles.profileSub} numberOfLines={1}>@{userData?.username || 'user'}{userData?.role ? `  •  ${userData.role}` : ''}</Text>
              </View>
              <View style={styles.editChip}>
                <MaterialCommunityIcons name="pencil-outline" size={15} color={COLORS.primary} />
                <Text style={styles.editChipText}>Edit</Text>
              </View>
            </Pressable>
          </FadeUp>

          <FadeUp reduce={reduce} delay={140}>
            <SectionTitle>Account</SectionTitle>
            <View style={styles.section}>
              <SettingItem icon="account-edit-outline" label="Edit Profile" subtext="Update your name and details" tint={COLORS.mint} color={COLORS.primary}
                onPress={() => navigation.navigate('EditProfile')} disabled={isDeleting} />
              <SettingItem icon="bell-outline" label="Notifications" tint="#DBEAFE" color="#1D4ED8" badge="Soon"
                onPress={() => show('Notifications are coming soon.', 'info')} disabled={isDeleting} last />
            </View>
          </FadeUp>

          <FadeUp reduce={reduce} delay={220}>
            <SectionTitle>Data management</SectionTitle>
            <View style={styles.section}>
              <SettingItem icon="database-remove-outline" label="Clear Local History" subtext="Delete local logs but keep account" tint="#FEF3C7" color="#B45309"
                onPress={() => setConfirm('clear_logs')} disabled={isDeleting} last />
            </View>
          </FadeUp>

          <FadeUp reduce={reduce} delay={300}>
            <SectionTitle danger>Danger zone</SectionTitle>
            <View style={[styles.section, styles.dangerSection]}>
              <SettingItem icon="account-remove-outline" label="Delete Account" subtext="Permanently remove user & data" tint="#FEE2E2" color={COLORS.danger} destructive
                onPress={() => setConfirm('delete_account')} disabled={isDeleting} last />
            </View>
          </FadeUp>

          <FadeUp reduce={reduce} delay={380}>
            <Pressable style={styles.logoutBtn} onPress={() => setConfirm('logout')} disabled={isDeleting} accessibilityRole="button" accessibilityLabel="Log out"
              android_ripple={{ color: 'rgba(56,124,68,0.12)' }}>
              <MaterialCommunityIcons name="logout" size={20} color={COLORS.primary} />
              <Text style={styles.logoutText}>Log out</Text>
            </Pressable>

            <View style={styles.aboutCard}>
              <View style={styles.aboutIcon}>
                <MaterialCommunityIcons name="bird" size={24} color={COLORS.primary} />
              </View>
              <Text style={styles.aboutTitle}>BirdTrails</Text>
              <Text style={styles.versionText}>Version 1.0.0 • East Kolkata Wetlands</Text>
            </View>
          </FadeUp>
        </View>
      </ScrollView>

      {/* TOAST */}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            { bottom: insets.bottom + 20, opacity: toastAnim, transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] },
            toast.type === 'error' && { backgroundColor: '#B91C1C' },
            toast.type === 'info' && { backgroundColor: '#1E40AF' },
          ]}
        >
          <MaterialCommunityIcons name={toast.type === 'error' ? 'alert-circle-outline' : toast.type === 'info' ? 'information-outline' : 'check-circle-outline'} size={20} color="#fff" />
          <Text style={styles.toastText}>{toast.msg}</Text>
        </Animated.View>
      ) : null}

      {/* CONFIRMATION SHEET */}
      <Modal animationType="fade" transparent visible={!!confirm} onRequestClose={() => setConfirm(null)} statusBarTranslucent>
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirm(null)} accessibilityLabel="Dismiss" />
          {cfg ? (
            <View style={styles.modalContent}>
              <View style={[styles.modalIcon, { backgroundColor: cfg.tint }]}>
                <MaterialCommunityIcons name={cfg.icon} size={30} color={cfg.color} />
              </View>
              <Text style={styles.modalTitle}>{cfg.title}</Text>
              <Text style={styles.modalText}>{cfg.text}</Text>
              <View style={styles.modalActions}>
                <Pressable style={styles.modalBtnCancel} onPress={() => setConfirm(null)} accessibilityRole="button">
                  <Text style={styles.modalBtnTextCancel}>Cancel</Text>
                </Pressable>
                <Pressable style={[styles.modalBtnConfirm, { backgroundColor: cfg.actionColor }]} onPress={handleConfirm} accessibilityRole="button">
                  <Text style={styles.modalBtnTextConfirm}>{cfg.action}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* BLOCKING OVERLAY WHILE THE ACCOUNT IS DELETED */}
      {isDeleting ? (
        <View style={styles.deletingOverlay} accessibilityLiveRegion="polite">
          <View style={styles.deletingBox}>
            <ActivityIndicator size="large" color={COLORS.danger} />
            <Text style={styles.deletingTitle}>Deleting your account…</Text>
            <Text style={styles.deletingText}>Please keep the app open.</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 70, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -40, top: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff', letterSpacing: -0.4 },

  body: { paddingHorizontal: 20 },

  /* profile card */
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: -44, backgroundColor: '#fff', borderRadius: 24, padding: 16, borderWidth: 1, borderColor: '#E5EDE6', elevation: 5, shadowColor: '#06180F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, overflow: 'hidden' },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  profileName: { fontSize: 18, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.3 },
  profileSub: { fontSize: 13, color: COLORS.muted, marginTop: 2, textTransform: 'capitalize' },
  editChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.mint, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  editChipText: { color: COLORS.primary, fontWeight: '800', fontSize: 13 },

  /* sections */
  sectionHeader: { fontSize: 13, fontWeight: '800', color: COLORS.muted, marginBottom: 10, marginTop: 24, marginLeft: 6, letterSpacing: 0.4 },
  section: { backgroundColor: '#fff', borderRadius: 24, borderWidth: 1, borderColor: '#E5EDE6', overflow: 'hidden' },
  dangerSection: { borderColor: '#FECACA', backgroundColor: '#FFFBFB' },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  itemBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2EE' },
  iconBox: { width: 44, height: 44, borderRadius: 15, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  textContainer: { flex: 1 },
  label: { fontSize: 16, fontWeight: '700', color: COLORS.deep },
  labelDestructive: { color: COLORS.danger },
  subtext: { fontSize: 12.5, color: COLORS.muted, marginTop: 2, lineHeight: 17 },
  soonPill: { backgroundColor: '#E0E7FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  soonText: { fontSize: 11.5, fontWeight: '800', color: '#4338CA' },

  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24, height: 54, borderRadius: 27, borderWidth: 1.5, borderColor: COLORS.primary, overflow: 'hidden' },
  logoutText: { fontSize: 16, fontWeight: '800', color: COLORS.primary },

  aboutCard: { alignItems: 'center', marginTop: 32, marginBottom: 10 },
  aboutIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  aboutTitle: { fontSize: 16, fontWeight: '800', color: COLORS.deep },
  versionText: { color: '#9CA3AF', fontSize: 12.5, marginTop: 3, fontWeight: '600' },

  /* toast */
  toast: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.deep, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, elevation: 8 },
  toastText: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600', lineHeight: 19 },

  /* modal */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalContent: { width: '100%', backgroundColor: '#fff', borderRadius: 28, padding: 24, alignItems: 'center', elevation: 8 },
  modalIcon: { width: 64, height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 21, fontWeight: '800', color: COLORS.deep, marginBottom: 8, letterSpacing: -0.3 },
  modalText: { fontSize: 14.5, color: COLORS.muted, textAlign: 'center', lineHeight: 21, marginBottom: 24 },
  modalActions: { flexDirection: 'row', width: '100%', gap: 12 },
  modalBtnCancel: { flex: 1, height: 50, borderRadius: 25, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  modalBtnConfirm: { flex: 1.2, height: 50, borderRadius: 25, justifyContent: 'center', alignItems: 'center' },
  modalBtnTextCancel: { color: '#374151', fontWeight: '800', fontSize: 15 },
  modalBtnTextConfirm: { color: '#fff', fontWeight: '800', fontSize: 15 },

  /* deleting overlay */
  deletingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(11,31,20,0.65)', justifyContent: 'center', alignItems: 'center', zIndex: 50, elevation: 50 },
  deletingBox: { backgroundColor: '#fff', borderRadius: 24, paddingVertical: 28, paddingHorizontal: 34, alignItems: 'center', gap: 8 },
  deletingTitle: { fontSize: 17, fontWeight: '800', color: COLORS.deep, marginTop: 8 },
  deletingText: { fontSize: 13.5, color: COLORS.muted },
});

export default SettingsScreen;