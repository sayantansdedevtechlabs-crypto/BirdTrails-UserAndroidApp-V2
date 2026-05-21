import React, { useState, useContext } from 'react';
import { 
  View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, StatusBar, 
  Image, Platform, Alert, ActivityIndicator, KeyboardAvoidingView 
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Geolocation from '@react-native-community/geolocation';
import { CommonActions } from '@react-navigation/native';
import { ObservationContext } from '../../../context/ObservationContext'; 
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// ➤ NEW: Import Image Picker
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';

const AddDetailsScreen = ({ route, navigation }) => {
  const { bird } = route.params;
  const { addObservation } = useContext(ObservationContext);
  const insets = useSafeAreaInsets();

  const [count, setCount] = useState('1');
  const [flora, setFlora] = useState('');
  const [waterBody, setWaterBody] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  
  // ➤ NEW: State for the custom photo
  const [customPhotoUri, setCustomPhotoUri] = useState(null);

  // ➤ NEW: Handle taking or choosing a photo
  const handleAddPhoto = () => {
    Alert.alert(
      "Attach Photo",
      "Take a new photo or choose from gallery",
      [
        { 
          text: "Open Camera", 
          onPress: async () => {
            const result = await launchCamera({ mediaType: 'photo', quality: 0.8 });
            if (!result.didCancel && result.assets) {
              setCustomPhotoUri(result.assets[0].uri);
            }
          } 
        },
        { 
          text: "Choose Gallery", 
          onPress: async () => {
            const result = await launchImageLibrary({ mediaType: 'photo', quality: 0.8 });
            if (!result.didCancel && result.assets) {
              setCustomPhotoUri(result.assets[0].uri);
            }
          } 
        },
        { text: "Cancel", style: "cancel" }
      ]
    );
  };

  const handleSubmit = () => {
    setLoading(true);

    // 1. Get GPS Location
    Geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        saveAndExit(latitude, longitude);
      },
      (error) => {
        console.log("GPS Error:", error);
        Alert.alert(
            "GPS Failed", 
            "Could not fetch location. Saving entry without coordinates.",
            [{ text: "OK", onPress: () => saveAndExit(0, 0) }]
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 }
    );
  };

  const saveAndExit = async (latitude, longitude) => {
    const newLog = {
      id: Date.now().toString(),
      type: 'random', 
      birdId: bird.id,
      birdName: bird.common_name,
      birdSci: bird.scientific_name,
      // ➤ FIX: If they took a custom photo, save that URI instead of the placeholder!
      birdImage: customPhotoUri ? { uri: customPhotoUri } : (bird.image || bird.thumbnail), 
      count: parseInt(count) || 1, 
      flora: flora,
      waterBody: waterBody,
      notes: notes,
      timestamp: new Date().toISOString(),
      lat: latitude, 
      lng: longitude, 
      locationName: waterBody ? `Near ${waterBody}` : 'East Kolkata Wetlands',
      isSynced: false, 
      isCustom: bird.isCustom || false // ➤ Pass the flag to context so it doesn't pollute the main DB
    };

    await addObservation(newLog);
    setLoading(false);

    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'MainApp', params: { screen: 'Logs' } }],
      })
    );
  };

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      
      {/* Header */}
      <View style={[styles.header, { marginTop: insets.top }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.headerTextContainer}>
          <Text style={styles.title}>Add Details</Text>
          <Text style={styles.stepText}>Step 2 of 2</Text>
        </View>
        <View style={{ width: 40 }} /> 
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView 
            contentContainerStyle={styles.content} 
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
        >
            {/* Standard Bird Card */}
            <View style={styles.birdCard}>
                <Image source={bird.thumbnail || bird.image || { uri: 'https://via.placeholder.com/60' }} style={styles.birdImage} />
                <View style={styles.birdInfo}>
                    <Text style={styles.birdName}>{bird.common_name}</Text>
                    <Text style={styles.birdSci}>{bird.scientific_name}</Text>
                </View>
                <MaterialCommunityIcons name="check-circle" size={24} color="#387C44" />
            </View>

            {/* ➤ NEW: DYNAMIC CAMERA PLACEHOLDER FOR UNKNOWN BIRDS */}
            {bird.isCustom && (
              <TouchableOpacity style={styles.photoPlaceholder} onPress={handleAddPhoto}>
                {customPhotoUri ? (
                  <Image source={{ uri: customPhotoUri }} style={styles.capturedPhoto} />
                ) : (
                  <View style={styles.photoPlaceholderInner}>
                    <MaterialCommunityIcons name="camera-plus" size={36} color="#9CA3AF" />
                    <Text style={styles.photoPlaceholderText}>Tap to attach bird photo</Text>
                    <Text style={styles.photoPlaceholderSub}>(Optional but recommended)</Text>
                  </View>
                )}
              </TouchableOpacity>
            )}

            {/* Count Input */}
            <Text style={styles.label}>Count (How many?)</Text>
            <View style={styles.countRow}>
                <TouchableOpacity style={styles.countBtn} onPress={() => {
                    const num = parseInt(count) || 0;
                    if(num > 1) setCount((num - 1).toString());
                }}>
                    <MaterialCommunityIcons name="minus" size={24} color="#374151" />
                </TouchableOpacity>
                <TextInput 
                    style={styles.countInput} 
                    keyboardType="numeric" 
                    value={count} 
                    onChangeText={setCount} 
                    textAlign="center"
                />
                <TouchableOpacity style={styles.countBtn} onPress={() => setCount((parseInt(count||0) + 1).toString())}>
                    <MaterialCommunityIcons name="plus" size={24} color="#374151" />
                </TouchableOpacity>
            </View>

            {/* Data Inputs */}
            <Text style={styles.label}>Nearby Plants</Text>
            <TextInput 
                style={styles.input} 
                placeholder="e.g., Water hyacinth..." 
                value={flora} 
                onChangeText={setFlora} 
            />

            <Text style={styles.label}>Nearby Habitat Description</Text>
            <TextInput 
                style={styles.input} 
                placeholder="e.g., Shallow pond..." 
                value={waterBody} 
                onChangeText={setWaterBody} 
            />

            <Text style={styles.label}>Notes</Text>
            <TextInput 
                style={[styles.input, styles.textArea]} 
                placeholder="Behavior, flock size, etc..." 
                multiline 
                value={notes} 
                onChangeText={setNotes} 
            />

            <View style={{ height: 100 }} />
        </ScrollView>

        {/* Footer */}
        <View style={styles.footer}>
            <TouchableOpacity 
                style={[styles.submitButton, loading && { backgroundColor: '#9CA3AF' }]} 
                onPress={handleSubmit}
                disabled={loading}
            >
            {loading ? (
                <ActivityIndicator color="#fff" />
            ) : (
                <Text style={styles.submitText}>Submit Observation</Text>
            )}
            </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingTop: StatusBar.currentHeight || 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 15, paddingTop: 10, backgroundColor: '#fff', elevation: 2 },
  backBtn: { padding: 8 },
  headerTextContainer: { alignItems: 'center' },
  title: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  stepText: { fontSize: 12, color: '#387C44', marginTop: 2, fontWeight: '600' },
  content: { padding: 20 },
  
  birdCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E3F9E5', padding: 15, borderRadius: 16, marginBottom: 15, borderWidth: 1, borderColor: '#387C44' },
  birdImage: { width: 60, height: 60, borderRadius: 30, marginRight: 15, backgroundColor: '#fff' },
  birdInfo: { flex: 1 },
  birdName: { fontSize: 18, fontWeight: 'bold', color: '#166534' },
  birdSci: { fontSize: 14, color: '#14532D', fontStyle: 'italic' },

  // ➤ STYLES FOR THE PHOTO UPLOAD BOX
  photoPlaceholder: { height: 160, backgroundColor: '#F3F4F6', borderRadius: 16, marginBottom: 20, borderWidth: 2, borderColor: '#D1D5DB', borderStyle: 'dashed', overflow: 'hidden' },
  photoPlaceholderInner: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  photoPlaceholderText: { marginTop: 8, fontSize: 15, color: '#4B5563', fontWeight: 'bold' },
  photoPlaceholderSub: { marginTop: 2, fontSize: 13, color: '#9CA3AF' },
  capturedPhoto: { width: '100%', height: '100%', resizeMode: 'cover' },

  label: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 8, marginTop: 10 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, fontSize: 16, color: '#111827' },
  textArea: { height: 100, textAlignVertical: 'top' },
  countRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  countBtn: { width: 50, height: 50, backgroundColor: '#fff', borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB' },
  countInput: { flex: 1, marginHorizontal: 15, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, height: 50, fontSize: 20, fontWeight: 'bold', color: '#111827' },
  footer: { padding: 20, backgroundColor: '#fff', elevation: 10, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  submitButton: { backgroundColor: '#387C44', paddingVertical: 18, borderRadius: 30, alignItems: 'center', shadowColor: "#387C44", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});

export default AddDetailsScreen;