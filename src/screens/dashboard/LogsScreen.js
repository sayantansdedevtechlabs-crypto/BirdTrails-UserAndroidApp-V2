import React, { useContext, useState } from 'react';
import { 
  View, Text, StyleSheet, FlatList, TouchableOpacity, StatusBar, Image, ActivityIndicator, 
  Modal, Platform, Alert
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ObservationContext } from '../../context/ObservationContext';
import { AuthContext } from '../../context/AuthContext'; 

const LogsScreen = ({ navigation }) => {
  // ➤ ADDED updateObservation to the context destructuring
  const { observations, syncToDatabase, syncSingleLog, isSyncing, deleteObservation, deleteAllLogs, updateObservation } = useContext(ObservationContext);
  const { userData } = useContext(AuthContext); 

  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState(null); 
  const [selectedId, setSelectedId] = useState(null);

  const confirmDelete = (id) => {
    setSelectedId(id);
    setModalType('delete_single');
    setModalVisible(true);
  };

  const confirmReset = () => {
    setModalType('delete_all');
    setModalVisible(true);
  };

  const handleConfirmAction = async () => {
    setModalVisible(false); 

    if (modalType === 'delete_single' && selectedId) {
        const result = await deleteObservation(selectedId, userData?.id);
        
        if (result && result.success) {
            Alert.alert("Deleted", "Observation successfully deleted from your device and database.");
        } else {
            Alert.alert("Error", result?.message || "Could not delete observation from the database. Check your connection.");
        }
    } else if (modalType === 'delete_all') {
        deleteAllLogs();
        Alert.alert("Cleared", "All local logs have been deleted.");
    }
  };

  const handleSyncAll = () => {
    if (userData && userData.id) {
      syncToDatabase(userData.id);
    } else {
      Alert.alert("Session Error", "Please log in again to sync your data.");
    }
  };

  const handleSingleSync = (logId) => {
    if (userData && userData.id) {
      syncSingleLog(logId, userData.id);
    } else {
      Alert.alert("Session Error", "Please log in again to sync your data.");
    }
  };

  // ➤ NEW: HANDLE FEEDBACK REQUEST
  const handleRequestFeedback = (log) => {
    if (log.needsFeedback) {
      Alert.alert("Already Submitted", "This observation is already waiting for expert review in your Feedback tab.");
      return;
    }

    Alert.alert(
      "Ask an Expert",
      `Do you want to submit "${log.birdName || 'this log'}" to the wetland experts for verification?`,
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Submit to Expert", 
          onPress: () => {
            if (updateObservation) {
              // Flags the log and pushes it to the Feedback screen
              updateObservation(log.id, { needsFeedback: true, feedbackStatus: 'pending' });
              Alert.alert("Submitted!", "Check the Expert Feedback screen for updates.");
            } else {
              Alert.alert("Setup Required", "Please add 'updateObservation' to your ObservationContext.");
            }
          } 
        }
      ]
    );
  };

  const pendingCount = observations.filter(o => !o.isSynced).length;

  const renderLogItem = ({ item }) => {
    const isCensus = item.type === 'point_count' || item.type === 'total_count' || item.type === 'census';
    const iconName = isCensus ? "chart-bar" : "camera";
    const iconColor = isCensus ? "#3730A3" : "#387C44";
    const borderColor = isCensus ? "#3730A3" : "transparent";

    let imageSource = require('../../assets/placeholder_bird.png'); 
    if (item.imageUri) {
        imageSource = { uri: item.imageUri };
    } else if (item.birdImage) {
        imageSource = typeof item.birdImage === 'string' && item.birdImage.startsWith('http') 
            ? { uri: item.birdImage } 
            : item.birdImage;
    }

    return (
      <View style={[styles.card, { borderLeftWidth: isCensus ? 4 : 0, borderLeftColor: borderColor }]}>
        
        <TouchableOpacity 
          style={styles.cardContentClickable}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('LogDetail', { log: item })}
        >
          {isCensus ? (
             <View style={[styles.cardImage, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#E0E7FF' }]}>
                <MaterialCommunityIcons name={iconName} size={32} color={iconColor} />
             </View>
          ) : (
             <Image source={imageSource} style={styles.cardImage} resizeMode="cover" />
          )}

          <View style={styles.textContainer}>
             <Text style={styles.commonName} numberOfLines={1}>
                 {isCensus ? (item.locationName || 'Census Session') : item.birdName}
             </Text>
             <Text style={styles.sciName}>
                 {isCensus ? `Mode: ${item.type.replace('_', ' ')}` : (item.birdSci || 'Random Sighting')}
             </Text>
             
             <View style={styles.metaRow}>
                <MaterialCommunityIcons name="calendar" size={12} color="#6B7280" />
                <Text style={styles.metaText}>
                    {item.timestamp ? new Date(item.timestamp).toLocaleDateString() : 'N/A'}
                </Text>
             </View>

             {/* Badge Row (Sync Status + Expert Status) */}
             <View style={{ flexDirection: 'row', gap: 6, marginTop: 2 }}>
               <View style={[styles.badge, item.isSynced ? styles.badgeSynced : styles.badgePending]}>
                  <Text style={[styles.badgeText, item.isSynced ? styles.textSynced : styles.textPending]}>
                      {item.isSynced ? 'Synced' : 'Pending Upload'}
                  </Text>
               </View>

               {/* ➤ NEW: Displays if it is under review */}
               {item.needsFeedback && (
                 <View style={[styles.badge, { backgroundColor: '#FEF3C7' }]}>
                    <Text style={[styles.badgeText, { color: '#B45309' }]}>
                      {item.feedbackStatus === 'answered' ? '✓ Expert Replied' : 'Expert Reviewing'}
                    </Text>
                 </View>
               )}
             </View>
          </View>
        </TouchableOpacity>

        {/* Action Column */}
        <View style={styles.actionContainer}>
            {/* Sync Button */}
            {!item.isSynced && (
                <TouchableOpacity style={styles.actionBtn} onPress={() => handleSingleSync(item.id)} disabled={isSyncing}>
                    <MaterialCommunityIcons name="cloud-upload-outline" size={22} color="#387C44" />
                </TouchableOpacity>
            )}
            
            {/* ➤ NEW: Ask Expert Button */}
            <TouchableOpacity style={styles.actionBtn} onPress={() => handleRequestFeedback(item)}>
                <MaterialCommunityIcons 
                  name={item.needsFeedback ? "comment-check-outline" : "comment-question-outline"} 
                  size={22} 
                  color={item.needsFeedback ? "#059669" : "#D97706"} 
                />
            </TouchableOpacity>

            {/* Delete Button */}
            <TouchableOpacity style={styles.actionBtn} onPress={() => confirmDelete(item.id)}>
                <MaterialCommunityIcons name="trash-can-outline" size={22} color="#EF4444" />
            </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Logs</Text>
        <TouchableOpacity 
            style={[styles.syncButton, (isSyncing || pendingCount === 0) && styles.syncingButton]} 
            onPress={handleSyncAll}
            disabled={isSyncing || pendingCount === 0}
        >
            {isSyncing ? <ActivityIndicator size="small" color="#fff" /> : 
            <>
              <MaterialCommunityIcons name={pendingCount === 0 ? "cloud-check" : "cloud-upload"} size={20} color="#fff" />
              <Text style={styles.syncText}>{pendingCount === 0 ? 'Synced' : 'Sync All'}</Text>
            </>}
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={styles.statsContainer}>
          <View style={styles.statItem}>
              <Text style={styles.statNumber}>{observations.length}</Text>
              <Text style={styles.statLabel}>Total</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: pendingCount > 0 ? '#D97706' : '#1F2937' }]}>
                  {pendingCount}
              </Text>
              <Text style={styles.statLabel}>Pending</Text>
          </View>
      </View>

      {/* List */}
      <FlatList
        data={observations}
        renderItem={renderLogItem}
        keyExtractor={item => item.id ? item.id.toString() : Math.random().toString()}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={
            observations.length > 0 ? (
                <TouchableOpacity style={styles.resetButton} onPress={confirmReset}>
                    <Text style={styles.resetText}>Delete All Data</Text>
                </TouchableOpacity>
            ) : null
        }
      />

      {observations.length === 0 && (
          <View style={styles.emptyState}>
              <MaterialCommunityIcons name="notebook-outline" size={48} color="#D1D5DB" />
              <Text style={styles.emptyText}>No observations yet</Text>
              <Text style={styles.emptySubText}>Start by adding a sighting!</Text>
          </View>
      )}

      {/* CUSTOM MODAL */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
                <View style={styles.modalIcon}>
                    <MaterialCommunityIcons name="alert" size={28} color="#DC2626" />
                </View>
            </View>
            <Text style={styles.modalTitle}>
                {modalType === 'delete_all' ? 'Delete All Logs?' : 'Delete Log?'}
            </Text>
            <Text style={styles.modalText}>
                {modalType === 'delete_all' 
                    ? 'This will wipe all local data. This action cannot be undone.' 
                    : 'Are you sure you want to remove this observation?'}
            </Text>
            <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalBtnCancel} onPress={() => setModalVisible(false)}>
                    <Text style={styles.modalBtnTextCancel}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalBtnDelete} onPress={handleConfirmAction}>
                    <Text style={styles.modalBtnTextDelete}>Delete</Text>
                </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingTop: Platform.OS === 'android' ? 20 : 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#fff', elevation: 2 },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#111827' },
  syncButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#387C44', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, gap: 5 },
  syncingButton: { backgroundColor: '#9CA3AF' },
  syncText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  
  statsContainer: { flexDirection: 'row', backgroundColor: '#fff', margin: 20, borderRadius: 12, padding: 15, elevation: 1 },
  statItem: { flex: 1, alignItems: 'center' },
  statNumber: { fontSize: 20, fontWeight: 'bold', color: '#1F2937' },
  statLabel: { fontSize: 12, color: '#6B7280' },
  statDivider: { width: 1, backgroundColor: '#E5E7EB' },

  listContent: { paddingHorizontal: 20, paddingBottom: 100 },

  card: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 12, marginBottom: 12, padding: 10, elevation: 1, alignItems: 'center' },
  
  cardContentClickable: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  cardImage: { width: 70, height: 70, borderRadius: 8, backgroundColor: '#E5E7EB' },
  textContainer: { flex: 1, marginLeft: 12 },
  
  commonName: { fontSize: 16, fontWeight: 'bold', color: '#111827', textTransform: 'capitalize' },
  sciName: { fontSize: 12, color: '#6B7280', fontStyle: 'italic', marginBottom: 4, textTransform: 'capitalize' },
  
  metaRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  metaText: { fontSize: 12, color: '#6B7280', marginLeft: 4 },

  badge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  badgePending: { backgroundColor: '#FEF3C7' },
  badgeSynced: { backgroundColor: '#D1FAE5' },
  badgeText: { fontSize: 10, fontWeight: 'bold' },
  textPending: { color: '#D97706' },
  textSynced: { color: '#059669' },

  actionContainer: { paddingLeft: 10, borderLeftWidth: 1, borderLeftColor: '#F3F4F6', marginLeft: 5, justifyContent: 'center', gap: 12 },
  actionBtn: { padding: 4, alignItems: 'center' }, 

  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 50 },
  emptyText: { fontSize: 18, fontWeight: '600', color: '#374151', marginTop: 10 },
  emptySubText: { fontSize: 14, color: '#9CA3AF' },
  
  resetButton: { marginTop: 20, padding: 15, backgroundColor: '#FEE2E2', borderRadius: 12, alignItems: 'center' },
  resetText: { color: '#DC2626', fontWeight: 'bold' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: '85%', backgroundColor: '#fff', borderRadius: 16, padding: 24, alignItems: 'center', elevation: 5 },
  modalHeader: { marginBottom: 16 },
  modalIcon: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#FEE2E2', justifyContent: 'center', alignItems: 'center' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827', marginBottom: 8 },
  modalText: { fontSize: 14, color: '#6B7280', textAlign: 'center', marginBottom: 24 },
  modalActions: { flexDirection: 'row', width: '100%', gap: 12 },
  modalBtnCancel: { flex: 1, padding: 12, borderRadius: 8, backgroundColor: '#F3F4F6', alignItems: 'center' },
  modalBtnDelete: { flex: 1, padding: 12, borderRadius: 8, backgroundColor: '#DC2626', alignItems: 'center' },
  modalBtnTextCancel: { color: '#374151', fontWeight: '600' },
  modalBtnTextDelete: { color: '#FFFFFF', fontWeight: 'bold' }
});

export default LogsScreen;