import React, { useState, useContext, useRef, useEffect } from 'react';
import { 
  View, Text, StyleSheet, SafeAreaView, TouchableOpacity, FlatList, Image, StatusBar, Modal, TextInput, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ObservationContext } from '../../context/ObservationContext';
import { AuthContext } from '../../context/AuthContext';
import { supabase } from '../../config/supabaseClient';

const FeedbackScreen = ({ navigation }) => {
  const { observations, updateObservation } = useContext(ObservationContext);
  const { userData } = useContext(AuthContext); 
  
  const [activeTab, setActiveTab] = useState('Pending');
  const [selectedLog, setSelectedLog] = useState(null);
  const [realDbId, setRealDbId] = useState(null); 
  
  const [messageText, setMessageText] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [isLoadingChat, setIsLoadingChat] = useState(false);
  const [syncError, setSyncError] = useState(false);
  
  const scrollViewRef = useRef();

  const safeObservations = observations || [];
  const feedbackLogs = safeObservations.filter(log => log.needsFeedback === true);
  
  const pendingLogs = feedbackLogs.filter(log => log.feedbackStatus !== 'answered');
  const answeredLogs = feedbackLogs.filter(log => log.feedbackStatus === 'answered');

  const displayLogs = activeTab === 'Pending' ? pendingLogs : answeredLogs;

  // ➤ GLOBAL LISTENER: Watch for Admin answering logs in the background!
  useEffect(() => {
    if (!userData) return;

    const globalChannel = supabase
      .channel('global_obs_updates')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'observations', filter: `user_id=eq.${userData.id}` }, 
      (payload) => {
        if (payload.new.feedback_status) {
          // Find the local log that matches the cloud timestamp
          const localMatch = safeObservations.find(o => o.timestamp === payload.new.timestamp);
          if (localMatch) {
            updateObservation(localMatch.id, { feedbackStatus: payload.new.feedback_status });
          }
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(globalChannel); };
  }, [userData, safeObservations]);

  const openChat = (log) => {
    setSelectedLog(log);
    setRealDbId(null);
    setChatMessages([]);
    setSyncError(false);
  };

  // ➤ UPGRADED: Real-Time Chat Fetcher + Read Receipts (Blue Ticks)
  useEffect(() => {
    if (!selectedLog) return;

    let channel;

    const initChat = async () => {
      setIsLoadingChat(true);

      const { data: dbLog, error: logError } = await supabase
        .from('observations')
        .select('id')
        .eq('timestamp', selectedLog.timestamp)
        .single();

      if (logError || !dbLog) {
        setSyncError(true);
        setIsLoadingChat(false);
        return;
      }

      const activeCloudId = dbLog.id;
      setRealDbId(activeCloudId); 

      const { data: msgs } = await supabase
        .from('feedback_messages')
        .select('*')
        .eq('observation_id', activeCloudId)
        .order('created_at', { ascending: true });

      if (msgs) setChatMessages(msgs);
      setIsLoadingChat(false);

      channel = supabase
        .channel(`chat_${activeCloudId}`)
        .on(
          'postgres_changes', 
          { event: 'INSERT', schema: 'public', table: 'feedback_messages', filter: `observation_id=eq.${activeCloudId}` }, 
          (payload) => {
            setChatMessages((prev) => [...prev, payload.new]);
            
            // Instantly update UI to "Answered" if Admin replies while chat is open
            if (payload.new.sender_type === 'admin') {
               updateObservation(selectedLog.id, { feedbackStatus: 'answered' });
               setSelectedLog(prev => ({ ...prev, feedbackStatus: 'answered' }));
            }
          }
        )
        .on(
          'postgres_changes', 
          { event: 'UPDATE', schema: 'public', table: 'feedback_messages', filter: `observation_id=eq.${activeCloudId}` }, 
          (payload) => {
            // ➤ Updates Gray Ticks to Blue Ticks live!
            setChatMessages((prev) => prev.map(msg => msg.id === payload.new.id ? payload.new : msg));
          }
        )
        .subscribe();
    };

    initChat();

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [selectedLog]);

  const handleSendMessage = async () => {
    if (!messageText.trim() || !userData || !realDbId) return;
    
    const newMsgText = messageText.trim();
    setMessageText(''); 

    const newMsg = {
      observation_id: realDbId,
      user_id: userData.id,
      sender_type: 'user',
      text: newMsgText,
      is_read: false // Starts unread (Gray Ticks)
    };

    const { error } = await supabase.from('feedback_messages').insert([newMsg]);

    if (error) {
      alert("Failed to send message. Check your connection.");
      return;
    }

    if (selectedLog.feedbackStatus === 'answered') {
       updateObservation(selectedLog.id, { feedbackStatus: 'pending' });
       setSelectedLog(prev => ({ ...prev, feedbackStatus: 'pending' }));
    }
  };

  const formatTime = (isoString) => {
    if (!isoString) return '';
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const renderLogItem = ({ item }) => (
    <TouchableOpacity style={styles.card} activeOpacity={0.8} onPress={() => openChat(item)}>
      <Image 
        source={item.birdImage?.uri ? { uri: item.birdImage.uri } : require('/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/assets/placeholder_bird.png')} 
        style={styles.cardImg} 
      />
      <View style={styles.cardInfo}>
        <Text style={styles.cardTitle}>{item.birdName || 'Unknown Species'}</Text>
        <Text style={styles.cardSub}>{new Date(item.timestamp).toLocaleDateString()} • {item.locationName || 'EKW'}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
          <MaterialCommunityIcons 
            name={item.feedbackStatus === 'answered' ? "check-decagram" : "clock-outline"} 
            size={14} 
            color={item.feedbackStatus === 'answered' ? "#059669" : "#D97706"} 
          />
          <Text style={[styles.statusText, { color: item.feedbackStatus === 'answered' ? "#059669" : "#D97706" }]}>
            {item.feedbackStatus === 'answered' ? 'Expert Replied' : 'Awaiting Review'}
          </Text>
        </View>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color="#9CA3AF" />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAFAFA" />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Expert Feedback</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.tabContainer}>
        <TouchableOpacity style={[styles.tab, activeTab === 'Pending' && styles.activeTab]} onPress={() => setActiveTab('Pending')}>
          <Text style={[styles.tabText, activeTab === 'Pending' && styles.activeTabText]}>Pending Review</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, activeTab === 'Answered' && styles.activeTab]} onPress={() => setActiveTab('Answered')}>
          <Text style={[styles.tabText, activeTab === 'Answered' && styles.activeTabText]}>Answered</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={displayLogs}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={renderLogItem}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name={activeTab === 'Pending' ? "text-box-search-outline" : "check-all"} size={60} color="#D1D5DB" />
            <Text style={styles.emptyTitle}>No {activeTab} Requests</Text>
            <Text style={styles.emptySub}>
              {activeTab === 'Pending' 
                ? "When you request expert ID on a log, it will appear here." 
                : "Answered feedback requests will be stored here."}
            </Text>
          </View>
        }
      />

      <Modal visible={!!selectedLog} animationType="slide" transparent={false} onRequestClose={() => setSelectedLog(null)}>
        <SafeAreaView style={styles.waModalContainer}>
          <StatusBar barStyle="light-content" backgroundColor="#075E54" />
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            
            <View style={styles.waHeader}>
              <TouchableOpacity onPress={() => setSelectedLog(null)} style={styles.waHeaderLeft}>
                <MaterialCommunityIcons name="arrow-left" size={24} color="#fff" />
                <Image source={{uri: 'https://ui-avatars.com/api/?name=E+K&background=fff&color=075E54'}} style={styles.waAvatar} />
              </TouchableOpacity>
              <View style={styles.waHeaderInfo}>
                <Text style={styles.waHeaderName}>EKW Expert</Text>
                <Text style={styles.waHeaderStatus}>Typically replies in 24h</Text>
              </View>
            </View>

            <View style={styles.waChatArea}>
              {isLoadingChat ? (
                <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
                   <ActivityIndicator size="large" color="#075E54" />
                   <Text style={{marginTop: 10, color: '#075E54', fontWeight: 'bold'}}>Connecting to secure chat...</Text>
                </View>
              ) : syncError ? (
                <View style={{flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30}}>
                   <MaterialCommunityIcons name="cloud-off-outline" size={60} color="#8696A0" />
                   <Text style={{marginTop: 15, color: '#54656F', textAlign: 'center', fontSize: 16}}>
                     This log hasn't reached the server yet. Please go to your Logs screen and tap "Sync All" before chatting with the expert!
                   </Text>
                </View>
              ) : (
                <ScrollView 
                  contentContainerStyle={{ padding: 15, paddingBottom: 20 }}
                  ref={scrollViewRef}
                  onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
                >
                  <View style={styles.waSecurityBox}>
                    <MaterialCommunityIcons name="lock" size={12} color="#54656F" style={{marginRight: 4}}/>
                    <Text style={styles.waSecurityText}>Messages are sent directly to East Kolkata Wetlands administrators.</Text>
                  </View>

                  <View style={styles.waQuoteCard}>
                    <View style={styles.waQuoteIndicator} />
                    <View style={styles.waQuoteContent}>
                      <Text style={styles.waQuoteTitle}>Observation Reference</Text>
                      <Text style={styles.waQuoteText}>{selectedLog?.birdName || 'Unknown Species'}</Text>
                      <Text style={styles.waQuoteSub}>Count: {selectedLog?.count || 1} • {new Date(selectedLog?.timestamp).toLocaleDateString()}</Text>
                    </View>
                    <Image source={selectedLog?.birdImage?.uri ? { uri: selectedLog.birdImage.uri } : require('/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/assets/placeholder_bird.png')} style={styles.waQuoteImg} />
                  </View>

                  {chatMessages.map((msg) => {
                    const isUser = msg.sender_type === 'user';
                    return (
                      <View key={msg.id} style={[styles.waMsgRow, isUser ? styles.waMsgRowRight : styles.waMsgRowLeft]}>
                        <View style={[styles.waBubble, isUser ? styles.waBubbleUser : styles.waBubbleAdmin]}>
                          <Text style={styles.waMsgText}>{msg.text}</Text>
                          <View style={styles.waTimeRow}>
                            <Text style={styles.waTimeText}>{formatTime(msg.created_at)}</Text>
                            
                            {/* ➤ BLUE TICK LOGIC */}
                            {isUser && (
                              <MaterialCommunityIcons 
                                name="check-all" 
                                size={14} 
                                color={msg.is_read ? "#53BDEB" : "#8696A0"} 
                                style={{ marginLeft: 4 }} 
                              />
                            )}

                          </View>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            <View style={styles.waInputArea}>
              <View style={styles.waInputBox}>
                <TextInput 
                  style={styles.waInput} 
                  placeholder={syncError ? "Sync required to send..." : "Message"} 
                  placeholderTextColor="#8696A0"
                  value={messageText}
                  onChangeText={setMessageText}
                  multiline
                  editable={!syncError && !isLoadingChat}
                />
              </View>
              <TouchableOpacity 
                style={[styles.waSendBtn, (!messageText.trim() || syncError) && { opacity: 0.7 }]} 
                onPress={handleSendMessage}
                disabled={!messageText.trim() || syncError}
              >
                <MaterialCommunityIcons name="send" size={22} color="#fff" style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            </View>

          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

    </SafeAreaView>
  );
};

// ... ALL STYLES REMAIN EXACTLY THE SAME AS BEFORE ...
const styles = StyleSheet.create({
  // Main Screen Styles
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 15, paddingBottom: 10 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  
  tabContainer: { flexDirection: 'row', marginHorizontal: 20, marginTop: 10, backgroundColor: '#F3F4F6', borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  activeTab: { backgroundColor: '#fff', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  tabText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  activeTabText: { color: '#111827' },

  listContent: { padding: 20, paddingBottom: 100 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 16, marginBottom: 12, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4 },
  cardImg: { width: 60, height: 60, borderRadius: 12, backgroundColor: '#F3F4F6' },
  cardInfo: { flex: 1, marginLeft: 15 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#111827' },
  cardSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  statusText: { fontSize: 11, fontWeight: '700', marginLeft: 4 },

  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 80 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#374151', marginTop: 15 },
  emptySub: { fontSize: 14, color: '#9CA3AF', textAlign: 'center', marginTop: 8, paddingHorizontal: 40, lineHeight: 20 },

  waModalContainer: { flex: 1, backgroundColor: '#ECE5DD' }, 
  
  waHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#075E54', paddingVertical: 10, paddingHorizontal: 10 },
  waHeaderLeft: { flexDirection: 'row', alignItems: 'center' },
  waAvatar: { width: 36, height: 36, borderRadius: 18, marginLeft: 5 },
  waHeaderInfo: { flex: 1, marginLeft: 12 },
  waHeaderName: { fontSize: 16, fontWeight: 'bold', color: '#fff' },
  waHeaderStatus: { fontSize: 12, color: '#D1FAE5', marginTop: 2 },

  waChatArea: { flex: 1, backgroundColor: '#ECE5DD' },
  
  waSecurityBox: { flexDirection: 'row', backgroundColor: '#FEFCE8', alignSelf: 'center', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 10, marginBottom: 20, maxWidth: '90%', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 1, elevation: 1 },
  waSecurityText: { fontSize: 11, color: '#54656F', textAlign: 'center', flex: 1 },

  waQuoteCard: { flexDirection: 'row', backgroundColor: '#E2F0CB', borderRadius: 8, overflow: 'hidden', marginBottom: 20, alignSelf: 'center', width: '95%', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 1, elevation: 1 },
  waQuoteIndicator: { width: 4, backgroundColor: '#25D366' },
  waQuoteContent: { flex: 1, padding: 10, justifyContent: 'center' },
  waQuoteTitle: { fontSize: 12, fontWeight: 'bold', color: '#075E54', marginBottom: 4 },
  waQuoteText: { fontSize: 14, color: '#111827' },
  waQuoteSub: { fontSize: 11, color: '#6B7280', marginTop: 4 },
  waQuoteImg: { width: 60, height: '100%', backgroundColor: '#fff' },

  waMsgRow: { flexDirection: 'row', marginBottom: 10, maxWidth: '85%' },
  waMsgRowLeft: { alignSelf: 'flex-start' },
  waMsgRowRight: { alignSelf: 'flex-end', justifyContent: 'flex-end' },
  
  waBubble: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 1, elevation: 1 },
  waBubbleUser: { backgroundColor: '#E7FFDB', borderTopRightRadius: 0 },
  waBubbleAdmin: { backgroundColor: '#fff', borderTopLeftRadius: 0 },
  
  waMsgText: { fontSize: 15, color: '#111827', lineHeight: 20 },
  waTimeRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 2, marginLeft: 15 },
  waTimeText: { fontSize: 10, color: '#6B7280' },

  waInputArea: { flexDirection: 'row', alignItems: 'flex-end', padding: 8, backgroundColor: 'transparent' },
  waInputBox: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: '#fff', borderRadius: 24, paddingHorizontal: 15, paddingTop: 10, paddingBottom: 10, marginRight: 8, minHeight: 48, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 1, elevation: 1 },
  waInput: { flex: 1, fontSize: 16, color: '#111827', maxHeight: 100, padding: 0 },
  
  waSendBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#00A884', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 1, elevation: 1 },
});

export default FeedbackScreen;