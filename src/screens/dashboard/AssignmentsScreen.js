import React, { useState, useContext, useCallback } from 'react';
import { 
  View, Text, StyleSheet, SafeAreaView, FlatList, TouchableOpacity, 
  ActivityIndicator, RefreshControl 
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';

// Database & Context
import { supabase } from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/config/supabaseClient.js'; 
import { AuthContext } from '../../context/AuthContext';

const AssignmentsScreen = ({ navigation }) => {
  const { userData } = useContext(AuthContext);
  
  const [pendingAssignments, setPendingAssignments] = useState([]);
  const [completedAssignments, setCompletedAssignments] = useState([]);
  const [activeTab, setActiveTab] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchAssignments = async () => {
    if (!userData?.id) return;
    
    try {
      setLoading(true);
      
      // Fetching directly from the dedicated survey_assignments table
      const { data, error } = await supabase
        .from('survey_assignments')
        .select('*')
        .eq('user_id', userData.id)
        .neq('status', 'cancelled') // Hide cancelled tasks
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Sort into Pending and Completed buckets
      const pending = (data || []).filter(item => item.status === 'pending');
      const completed = (data || []).filter(item => item.status === 'completed');

      setPendingAssignments(pending);
      setCompletedAssignments(completed);
    } catch (error) {
      console.error('Error fetching assignments:', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ➤ Re-fetch data whenever this screen comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchAssignments();
    }, [userData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchAssignments();
  };

  const getMethodologyLabel = (method) => {
    if (method === 'point_count') return 'Point Count (Stationary)';
    if (method === 'total_count') return 'Line Transect (Walking)';
    return 'Random Exploration';
  };

  const renderAssignmentCard = ({ item }) => {
    const isPending = activeTab === 'pending';
    
    return (
      <TouchableOpacity 
        style={styles.card}
        // Passes the full item object to the Detail Screen
        onPress={() => navigation.navigate('AssignmentDetail', { assignment: item })}
      >
        <View style={styles.cardHeader}>
          <View style={styles.titleRow}>
            <MaterialCommunityIcons 
              name={isPending ? "clipboard-text-clock-outline" : "clipboard-check-outline"} 
              size={20} 
              color={isPending ? "#1D4ED8" : "#166534"} 
            />
            <Text style={styles.cardTitle}>{item.title || 'Unnamed Assignment'}</Text>
          </View>
          
          <View style={[styles.badge, isPending ? styles.badgePending : styles.badgeCompleted]}>
            <Text style={[styles.badgeText, isPending ? styles.badgeTextPending : styles.badgeTextCompleted]}>
              {isPending ? 'PENDING' : 'COMPLETED'}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Methodology:</Text>
          <Text style={styles.infoValue}>{getMethodologyLabel(item.methodology)}</Text>
        </View>

        {item.instructions ? (
          <View style={styles.notesContainer}>
            <Text style={styles.notesTitle}>Dispatch Notes:</Text>
            <Text style={styles.notesText}>{item.instructions}</Text>
          </View>
        ) : null}

        <View style={styles.actionRow}>
          <Text style={styles.dateText}>
            {isPending ? 'Dispatched: ' : 'Completed: '} 
            {/* If completed, show completed_at time, otherwise show created_at */}
            {new Date(isPending ? item.created_at : (item.completed_at || item.created_at)).toLocaleDateString()}
          </Text>
          <MaterialCommunityIcons name="chevron-right" size={24} color="#64748B" />
        </View>
      </TouchableOpacity>
    );
  };

  const displayData = activeTab === 'pending' ? pendingAssignments : completedAssignments;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={28} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Assignments</Text>
        <View style={{ width: 40 }} /> 
      </View>

      <View style={styles.tabContainer}>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'pending' && styles.activeTab]} 
          onPress={() => setActiveTab('pending')}
        >
          <Text style={[styles.tabText, activeTab === 'pending' && styles.activeTabText]}>
            Pending ({pendingAssignments.length})
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'completed' && styles.activeTab]} 
          onPress={() => setActiveTab('completed')}
        >
          <Text style={[styles.tabText, activeTab === 'completed' && styles.activeTabText]}>
            Completed ({completedAssignments.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#1D4ED8" />
          <Text style={styles.loadingText}>Fetching tasks from dispatch...</Text>
        </View>
      ) : displayData.length === 0 ? (
        <View style={styles.centerContainer}>
            <MaterialCommunityIcons name={activeTab === 'pending' ? "clipboard-check-outline" : "clipboard-text-off-outline"} size={80} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>{activeTab === 'pending' ? "You're all caught up!" : "No completed tasks yet."}</Text>
        </View>
      ) : (
        <FlatList
          data={displayData}
          keyExtractor={(item) => item.id}
          renderItem={renderAssignmentCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1D4ED8']} />
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#fff' },
  backButton: { padding: 5, marginLeft: -5 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
  tabContainer: { flexDirection: 'row', backgroundColor: '#fff', paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  tab: { flex: 1, paddingVertical: 15, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  activeTab: { borderBottomColor: '#1D4ED8' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#64748B' },
  activeTabText: { color: '#1D4ED8', fontWeight: 'bold' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  loadingText: { marginTop: 15, color: '#64748B', fontWeight: '500' },
  emptyTitle: { fontSize: 22, fontWeight: 'bold', color: '#334155', marginTop: 20 },
  listContent: { padding: 20, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: '#E2E8F0', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 15 },
  titleRow: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: '#0F172A', marginLeft: 8, flex: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1 },
  badgePending: { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' },
  badgeCompleted: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
  badgeText: { fontSize: 10, fontWeight: 'bold' },
  badgeTextPending: { color: '#B45309' },
  badgeTextCompleted: { color: '#166534' },
  divider: { height: 1, backgroundColor: '#F1F5F9', marginBottom: 15 },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  infoLabel: { fontSize: 14, color: '#64748B', fontWeight: '600', width: 100 },
  infoValue: { fontSize: 14, color: '#334155', fontWeight: 'bold', flex: 1 },
  notesContainer: { backgroundColor: '#F8FAFC', padding: 15, borderRadius: 12, marginBottom: 15, borderWidth: 1, borderColor: '#F1F5F9' },
  notesTitle: { fontSize: 12, fontWeight: 'bold', color: '#64748B', marginBottom: 6, textTransform: 'uppercase' },
  notesText: { fontSize: 14, color: '#334155', fontStyle: 'italic', lineHeight: 20 },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 },
  dateText: { fontSize: 12, color: '#94A3B8', fontWeight: '500' }
});

export default AssignmentsScreen;