import React, { useState, useContext, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  Image,
  StatusBar,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  AccessibilityInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ObservationContext } from '../../context/ObservationContext';
import { AuthContext } from '../../context/AuthContext';
import { supabase } from '../../config/supabaseClient';

const COLORS = {
  primary: '#387C44',
  deep: '#0B1F14',
  mint: '#DCFCE7',
  page: '#F4F8F4',
  sun: '#F2C14E',
  muted: '#6B7280',
  chatBg: '#EDF3EE',
  userBubble: '#DDF3E1',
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
    Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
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

const validDate = (iso) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const formatDate = (iso) => {
  const d = validDate(iso);
  return d ? d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'Unknown date';
};
const formatTime = (iso) => {
  const d = validDate(iso);
  return d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
};
const dayLabel = (iso) => {
  const d = validDate(iso);
  if (!d) return '';
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return formatDate(iso);
};

/* Bird photo with a placeholder (no dependency on a file path) */
const LogImage = ({ log, style }) => {
  const [failed, setFailed] = useState(false);
  const uri = log?.birdImage?.uri;
  if (!uri || failed) {
    return (
      <View style={[style, styles.imagePlaceholder]}>
        <MaterialCommunityIcons name="bird" size={26} color="rgba(255,255,255,0.7)" />
      </View>
    );
  }
  return <Image source={{ uri }} style={style} onError={() => setFailed(true)} />;
};

const FeedbackScreen = ({ navigation }) => {
  const { observations, updateObservation } = useContext(ObservationContext);
  const { userData } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [activeTab, setActiveTab] = useState('Pending');
  const [selectedLog, setSelectedLog] = useState(null);
  const [realDbId, setRealDbId] = useState(null);

  const [messageText, setMessageText] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [isLoadingChat, setIsLoadingChat] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [syncError, setSyncError] = useState(false);

  const scrollViewRef = useRef(null);

  const safeObservations = observations || [];
  const feedbackLogs = safeObservations.filter((log) => log.needsFeedback === true);
  const pendingLogs = feedbackLogs.filter((log) => log.feedbackStatus !== 'answered');
  const answeredLogs = feedbackLogs.filter((log) => log.feedbackStatus === 'answered');
  const displayLogs = activeTab === 'Pending' ? pendingLogs : answeredLogs;

  // Latest values for the listeners below (so they don't have to resubscribe on every change)
  const observationsRef = useRef(safeObservations);
  observationsRef.current = safeObservations;
  const updateRef = useRef(updateObservation);
  updateRef.current = updateObservation;

  // GLOBAL LISTENER: watch for the admin answering logs in the background
  useEffect(() => {
    if (!userData) return undefined;
    const globalChannel = supabase
      .channel('global_obs_updates')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'observations', filter: `user_id=eq.${userData.id}` }, (payload) => {
        if (payload.new.feedback_status) {
          const localMatch = observationsRef.current.find((o) => o.timestamp === payload.new.timestamp);
          if (localMatch) updateRef.current(localMatch.id, { feedbackStatus: payload.new.feedback_status });
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(globalChannel); };
  }, [userData]);

  const openChat = (log) => {
    setSelectedLog(log);
    setRealDbId(null);
    setChatMessages([]);
    setSyncError(false);
  };
  const closeChat = () => setSelectedLog(null);

  // Real-time chat + read receipts (blue ticks)
  useEffect(() => {
    if (!selectedLog) return undefined;
    let channel;
    let cancelled = false;

    const initChat = async () => {
      setIsLoadingChat(true);
      const { data: dbLog, error: logError } = await supabase.from('observations').select('id').eq('timestamp', selectedLog.timestamp).single();
      if (cancelled) return;
      if (logError || !dbLog) {
        setSyncError(true);
        setIsLoadingChat(false);
        return;
      }

      const activeCloudId = dbLog.id;
      setRealDbId(activeCloudId);

      const { data: msgs } = await supabase.from('feedback_messages').select('*').eq('observation_id', activeCloudId).order('created_at', { ascending: true });
      if (cancelled) return;
      if (msgs) setChatMessages(msgs);
      setIsLoadingChat(false);

      channel = supabase
        .channel(`chat_${activeCloudId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'feedback_messages', filter: `observation_id=eq.${activeCloudId}` }, (payload) => {
          setChatMessages((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]));
          // Instantly show "Answered" if the admin replies while the chat is open
          if (payload.new.sender_type === 'admin') {
            updateRef.current(selectedLog.id, { feedbackStatus: 'answered' });
            setSelectedLog((prev) => (prev ? { ...prev, feedbackStatus: 'answered' } : prev));
          }
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'feedback_messages', filter: `observation_id=eq.${activeCloudId}` }, (payload) => {
          // Gray ticks turn blue live
          setChatMessages((prev) => prev.map((msg) => (msg.id === payload.new.id ? payload.new : msg)));
        })
        .subscribe();
    };

    initChat();
    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
    // Re-run only when a different log is opened, not when its status changes
  }, [selectedLog?.id, selectedLog?.timestamp]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSendMessage = async () => {
    const text = messageText.trim();
    if (!text || !userData || !realDbId || isSending) return;

    setIsSending(true);
    setMessageText('');

    const { data, error } = await supabase
      .from('feedback_messages')
      .insert([{ observation_id: realDbId, user_id: userData.id, sender_type: 'user', text, is_read: false }])
      .select()
      .single();

    if (error) {
      setMessageText(text);
      setIsSending(false);
      Alert.alert('Message not sent', 'Check your connection and try again. Your message is still in the box.');
      return;
    }

    // Show it right away (the live listener won't add it twice)
    setChatMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));

    if (selectedLog.feedbackStatus === 'answered') {
      updateObservation(selectedLog.id, { feedbackStatus: 'pending' });
      setSelectedLog((prev) => (prev ? { ...prev, feedbackStatus: 'pending' } : prev));
    }
    setIsSending(false);
  };

  const goToLogs = () => {
    closeChat();
    navigation.navigate('MainApp', { screen: 'Logs' });
  };

  /* ---------- list ---------- */
  const renderLogItem = ({ item, index }) => {
    const answered = item.feedbackStatus === 'answered';
    const animate = index < 8;
    const Wrap = animate ? FadeUp : View;
    const wrapProps = animate ? { reduce, delay: index * 50 } : {};
    return (
      <Wrap {...wrapProps} style={{ marginBottom: 12 }}>
        <PressScale label={`${item.birdName || 'Unknown species'}. ${answered ? 'Expert replied' : 'Awaiting review'}. Open chat`} onPress={() => openChat(item)} style={styles.card}>
          <LogImage log={item} style={styles.cardImg} />
          <View style={styles.cardInfo}>
            <Text style={styles.cardTitle} numberOfLines={1}>{item.birdName || 'Unknown Species'}</Text>
            <Text style={styles.cardSub} numberOfLines={1}>{formatDate(item.timestamp)} • {item.locationName || 'EKW'}</Text>
            <View style={[styles.statusPill, { backgroundColor: answered ? '#DCFCE7' : '#FEF3C7' }]}>
              <MaterialCommunityIcons name={answered ? 'check-decagram' : 'clock-outline'} size={13} color={answered ? '#047857' : '#B45309'} />
              <Text style={[styles.statusText, { color: answered ? '#047857' : '#B45309' }]}>{answered ? 'Expert replied' : 'Awaiting review'}</Text>
            </View>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={24} color="#9CA3AF" />
        </PressScale>
      </Wrap>
    );
  };

  const tabs = [
    { key: 'Pending', label: 'Pending review', count: pendingLogs.length },
    { key: 'Answered', label: 'Answered', count: answeredLogs.length },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <MaterialCommunityIcons name="message-text-outline" size={170} color="rgba(255,255,255,0.05)" style={styles.watermark} />
        <View style={styles.navBar}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8}
            android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
            <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
          </Pressable>
          <Text style={styles.headerTitle}>Expert Feedback</Text>
          <View style={{ width: 44 }} />
        </View>

        <View style={styles.segment} accessibilityRole="tablist">
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <Pressable key={t.key} style={[styles.segmentItem, active && styles.segmentActive]} onPress={() => setActiveTab(t.key)}
                accessibilityRole="tab" accessibilityState={{ selected: active }}>
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{t.label}</Text>
                <View style={[styles.countBadge, active && styles.countBadgeActive]}>
                  <Text style={[styles.countText, active && styles.countTextActive]}>{t.count}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        data={displayLogs}
        keyExtractor={(item, index) => (item.id !== undefined && item.id !== null ? String(item.id) : `log-${index}`)}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 40 }]}
        renderItem={renderLogItem}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <MaterialCommunityIcons name={activeTab === 'Pending' ? 'text-box-search-outline' : 'check-all'} size={36} color={COLORS.primary} />
            </View>
            <Text style={styles.emptyTitle}>No {activeTab.toLowerCase()} requests</Text>
            <Text style={styles.emptySub}>
              {activeTab === 'Pending'
                ? 'When you request expert ID on a log, it will appear here.'
                : 'Answered feedback requests will be stored here.'}
            </Text>
          </View>
        }
      />

      {/* CHAT */}
      <Modal visible={!!selectedLog} animationType="slide" transparent={false} onRequestClose={closeChat}>
        <View style={[styles.chatRoot, Platform.OS === 'ios' && { paddingTop: insets.top }]}>
          <StatusBar barStyle="light-content" backgroundColor={COLORS.deep} />
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.chatHeader}>
              <Pressable onPress={closeChat} style={styles.chatBack} accessibilityRole="button" accessibilityLabel="Close chat" hitSlop={8}
                android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}>
                <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
              </Pressable>
              <View style={styles.expertAvatar}>
                <MaterialCommunityIcons name="account-star" size={24} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.chatName}>EKW Expert</Text>
                <Text style={styles.chatStatus}>
                  {selectedLog?.feedbackStatus === 'answered' ? 'Replied to your request' : 'Typically replies in 24h'}
                </Text>
              </View>
            </View>

            <View style={styles.chatArea}>
              {isLoadingChat ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="large" color={COLORS.primary} />
                  <Text style={styles.centerText}>Connecting to secure chat…</Text>
                </View>
              ) : syncError ? (
                <View style={styles.centerBox}>
                  <View style={styles.emptyIcon}>
                    <MaterialCommunityIcons name="cloud-off-outline" size={36} color={COLORS.muted} />
                  </View>
                  <Text style={styles.syncText}>
                    This log hasn't reached the server yet. Go to your Logs screen and tap "Sync All" before chatting with the expert.
                  </Text>
                  <Pressable onPress={goToLogs} style={styles.syncBtn} accessibilityRole="button">
                    <Text style={styles.syncBtnText}>Go to My Logs</Text>
                  </Pressable>
                </View>
              ) : (
                <ScrollView
                  contentContainerStyle={{ padding: 16, paddingBottom: 20 }}
                  ref={scrollViewRef}
                  onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.securityBox}>
                    <MaterialCommunityIcons name="lock" size={12} color="#54656F" style={{ marginRight: 5 }} />
                    <Text style={styles.securityText}>Messages are sent directly to East Kolkata Wetlands administrators.</Text>
                  </View>

                  <View style={styles.quoteCard}>
                    <View style={styles.quoteIndicator} />
                    <View style={styles.quoteContent}>
                      <Text style={styles.quoteTitle}>Observation reference</Text>
                      <Text style={styles.quoteText} numberOfLines={1}>{selectedLog?.birdName || 'Unknown Species'}</Text>
                      <Text style={styles.quoteSub}>Count: {selectedLog?.count || 1} • {formatDate(selectedLog?.timestamp)}</Text>
                    </View>
                    <LogImage log={selectedLog} style={styles.quoteImg} />
                  </View>

                  {chatMessages.map((msg, i) => {
                    const isUser = msg.sender_type === 'user';
                    const d = validDate(msg.created_at);
                    const prev = i > 0 ? validDate(chatMessages[i - 1].created_at) : null;
                    const newDay = i === 0 || !d || !prev || d.toDateString() !== prev.toDateString();
                    return (
                      <React.Fragment key={msg.id}>
                        {newDay && d ? (
                          <View style={styles.dayChip}><Text style={styles.dayChipText}>{dayLabel(msg.created_at)}</Text></View>
                        ) : null}
                        <FadeUp reduce={reduce} style={[styles.msgRow, isUser ? styles.msgRowRight : styles.msgRowLeft]}>
                          <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleAdmin]}>
                            <Text style={styles.msgText}>{msg.text}</Text>
                            <View style={styles.timeRow}>
                              <Text style={styles.timeText}>{formatTime(msg.created_at)}</Text>
                              {isUser ? (
                                <MaterialCommunityIcons name="check-all" size={15} color={msg.is_read ? '#34A0DC' : '#8696A0'} style={{ marginLeft: 4 }} />
                              ) : null}
                            </View>
                          </View>
                        </FadeUp>
                      </React.Fragment>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            <View style={[styles.inputArea, { paddingBottom: Math.max(insets.bottom, 10) }]}>
              <View style={styles.inputBox}>
                <TextInput
                  style={styles.input}
                  placeholder={syncError ? 'Sync required to send…' : 'Message the expert'}
                  placeholderTextColor="#8696A0"
                  value={messageText}
                  onChangeText={setMessageText}
                  multiline
                  editable={!syncError && !isLoadingChat}
                  accessibilityLabel="Message"
                />
              </View>
              <Pressable
                style={[styles.sendBtn, (!messageText.trim() || syncError || isSending) && styles.sendBtnDisabled]}
                onPress={handleSendMessage}
                disabled={!messageText.trim() || syncError || isSending}
                accessibilityRole="button"
                accessibilityLabel="Send message"
              >
                {isSending ? <ActivityIndicator size="small" color="#fff" /> : <MaterialCommunityIcons name="send" size={22} color="#fff" style={{ marginLeft: 3 }} />}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.page },

  /* header */
  header: { backgroundColor: COLORS.deep, paddingHorizontal: 20, paddingBottom: 20, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
  watermark: { position: 'absolute', right: -30, top: 20 },
  navBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff', letterSpacing: -0.4 },

  segment: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 999, padding: 4 },
  segmentItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 42, borderRadius: 999 },
  segmentActive: { backgroundColor: '#fff' },
  segmentText: { fontSize: 13.5, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  segmentTextActive: { color: COLORS.deep },
  countBadge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  countBadgeActive: { backgroundColor: COLORS.mint },
  countText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  countTextActive: { color: COLORS.primary },

  /* list */
  listContent: { padding: 20, flexGrow: 1 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 22, borderWidth: 1, borderColor: '#E5EDE6', elevation: 2, shadowColor: '#06180F', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  cardImg: { width: 66, height: 66, borderRadius: 18, backgroundColor: '#E5E7EB' },
  imagePlaceholder: { backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  cardInfo: { flex: 1, marginLeft: 14, marginRight: 6 },
  cardTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.deep, letterSpacing: -0.2 },
  cardSub: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
  statusPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, marginTop: 8 },
  statusText: { fontSize: 11.5, fontWeight: '800' },

  emptyState: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 30 },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: COLORS.deep },
  emptySub: { fontSize: 14, color: COLORS.muted, textAlign: 'center', marginTop: 8, lineHeight: 21 },

  /* chat */
  chatRoot: { flex: 1, backgroundColor: COLORS.chatBg },
  chatHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.deep, paddingVertical: 12, paddingHorizontal: 12 },
  chatBack: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  expertAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.mint, justifyContent: 'center', alignItems: 'center', marginLeft: 2 },
  chatName: { fontSize: 17, fontWeight: '800', color: '#fff' },
  chatStatus: { fontSize: 12.5, color: '#B7E4C7', marginTop: 2, fontWeight: '600' },
  chatArea: { flex: 1, backgroundColor: COLORS.chatBg },

  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  centerText: { marginTop: 12, color: COLORS.primary, fontWeight: '800' },
  syncText: { color: '#54656F', textAlign: 'center', fontSize: 15, lineHeight: 22 },
  syncBtn: { marginTop: 18, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999, backgroundColor: COLORS.primary },
  syncBtnText: { color: '#fff', fontWeight: '800', fontSize: 14.5 },

  securityBox: { flexDirection: 'row', backgroundColor: '#FFF8DC', alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, marginBottom: 16, maxWidth: '92%', alignItems: 'center' },
  securityText: { fontSize: 11.5, color: '#54656F', textAlign: 'center', flexShrink: 1 },

  quoteCard: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', marginBottom: 18, alignSelf: 'center', width: '100%', borderWidth: 1, borderColor: '#DCE8DE' },
  quoteIndicator: { width: 5, backgroundColor: COLORS.primary },
  quoteContent: { flex: 1, padding: 12, justifyContent: 'center' },
  quoteTitle: { fontSize: 12, fontWeight: '800', color: COLORS.primary, marginBottom: 3 },
  quoteText: { fontSize: 15.5, fontWeight: '800', color: COLORS.deep },
  quoteSub: { fontSize: 12, color: COLORS.muted, marginTop: 3 },
  quoteImg: { width: 74, height: '100%', minHeight: 74, backgroundColor: '#E5E7EB' },

  dayChip: { alignSelf: 'center', backgroundColor: '#DCE6DE', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, marginVertical: 10 },
  dayChipText: { fontSize: 11.5, fontWeight: '800', color: '#4B5D50' },

  msgRow: { flexDirection: 'row', marginBottom: 8, maxWidth: '85%' },
  msgRowLeft: { alignSelf: 'flex-start' },
  msgRowRight: { alignSelf: 'flex-end', justifyContent: 'flex-end' },
  bubble: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18, elevation: 1, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  bubbleUser: { backgroundColor: COLORS.userBubble, borderBottomRightRadius: 5 },
  bubbleAdmin: { backgroundColor: '#fff', borderBottomLeftRadius: 5 },
  msgText: { fontSize: 15.5, color: '#111827', lineHeight: 21 },
  timeRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 3, marginLeft: 16 },
  timeText: { fontSize: 10.5, color: '#6B7280' },

  inputArea: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 10, paddingTop: 8, backgroundColor: COLORS.chatBg },
  inputBox: { flex: 1, backgroundColor: '#fff', borderRadius: 26, paddingHorizontal: 16, paddingVertical: 10, marginRight: 8, minHeight: 50, justifyContent: 'center', borderWidth: 1, borderColor: '#DCE8DE' },
  input: { fontSize: 16, color: '#111827', maxHeight: 110, padding: 0 },
  sendBtn: { width: 50, height: 50, borderRadius: 25, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', elevation: 3 },
  sendBtnDisabled: { opacity: 0.45 },
});

export default FeedbackScreen;