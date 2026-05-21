import React from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, StatusBar, Platform, Alert
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const CensusSetupScreen = ({ navigation }) => {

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
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.title}>Census Mode</Text>
        <View style={{ width: 40 }} /> 
      </View>

      <View style={styles.content}>
        
        {/* Info Text */}
        <Text style={styles.description}>
          Please select the methodology for your scientific census session.
        </Text>

        {/* ➤ OPTION 1: POINT COUNT */}
        <TouchableOpacity 
            style={styles.optionCard}
            onPress={() => handleStartCensus('Point Count', 'PointCount')}
        >
            <View style={styles.iconBox}>
                <MaterialCommunityIcons name="target" size={28} color="#3730A3" />
            </View>
            <View style={styles.optionText}>
                <Text style={styles.optionTitle}>Point Count</Text>
                <Text style={styles.optionSub}>10 Minutes • Stationary</Text>
                <Text style={styles.optionDesc}>
                    Stand at a fixed point. Record all birds seen or heard within a 10m radius.
                </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={24} color="#C7D2FE" />
        </TouchableOpacity>

        {/* ➤ OPTION 2: TOTAL COUNT */}
        <TouchableOpacity 
            style={styles.optionCard}
            onPress={() => handleStartCensus('Total Count', 'TotalCount')}
        >
            <View style={[styles.iconBox, { backgroundColor: '#ECFDF5' }]}>
                <MaterialCommunityIcons name="walk" size={28} color="#059669" />
            </View>
            <View style={styles.optionText}>
                <Text style={styles.optionTitle}>Total Count</Text>
                <Text style={styles.optionSub}>30 Minutes • Transect</Text>
                <Text style={styles.optionDesc}>
                    Walk a specific path. Record all individuals. The app will track your route automatically.
                </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={24} color="#A7F3D0" />
        </TouchableOpacity>

      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, backgroundColor: '#fff', elevation: 2 },
  title: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  content: { padding: 20 },
  
  description: { fontSize: 15, color: '#6B7280', marginBottom: 20, lineHeight: 22 },

  optionCard: { 
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', 
    padding: 20, borderRadius: 16, marginBottom: 16, elevation: 2,
    borderWidth: 1, borderColor: 'transparent'
  },
  iconBox: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#E0E7FF', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  optionText: { flex: 1 },
  optionTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  optionSub: { fontSize: 13, fontWeight: '600', color: '#4F46E5', marginTop: 2, marginBottom: 6 },
  optionDesc: { fontSize: 13, color: '#6B7280', lineHeight: 18 },
});

export default CensusSetupScreen;