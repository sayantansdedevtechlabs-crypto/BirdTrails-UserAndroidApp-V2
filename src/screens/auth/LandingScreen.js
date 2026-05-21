import React from 'react';
import { 
  View, 
  Text, 
  Image, 
  StyleSheet, 
  TouchableOpacity, 
  SafeAreaView, 
  StatusBar 
} from 'react-native';

const LandingScreen = ({ navigation }) => {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      
      {/* Header Section */}
      <View style={styles.header}>
        <Text style={styles.title}>BirdTrails</Text>
        <Text style={styles.subtitle}>East Kolkata Wetlands</Text>
      </View>

      {/* Hero Image - Updated to use local asset */}
      <View style={styles.imageContainer}>
        <Image 
          source={require('/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/assets/welcome2.png')} 
          style={styles.heroImage}
          resizeMode="cover"
        />
      </View>

      {/* Features List */}
      <View style={styles.featuresContainer}>
        <FeatureItem text="Browse 125+ wetland bird species" icon="🐦" />
        <FeatureItem text="Log sightings with photos" icon="📷" />
        <FeatureItem text="Join scientific bird census" icon="📍" />
        <FeatureItem text="Learn from ornithology experts" icon="📖" />
      </View>

      {/* Actions */}
      <View style={styles.footer}>
        <TouchableOpacity 
          style={styles.primaryButton}
          onPress={() => navigation.navigate('GetStarted')}
        >
          <Text style={styles.primaryButtonText}>Get Started</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.secondaryButton}
          onPress={() => navigation.navigate('Login')}
        >
          <Text style={styles.secondaryButtonText}>Log In</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

// Helper Component for the features list
const FeatureItem = ({ text, icon }) => (
  <View style={styles.featureRow}>
    <Text style={styles.featureIcon}>{icon}</Text>
    <Text style={styles.featureText}>{text}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
  },
  header: {
    marginTop: 40,
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#000',
    fontFamily: 'System', // Uses default system font (San Francisco on iOS / Roboto on Android)
  },
  subtitle: {
    fontSize: 16,
    color: '#555',
    marginTop: 5,
    fontWeight: '500',
  },
  imageContainer: {
    width: '100%',
    height:'35%', // Slightly taller to match your screenshot
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 30,
    elevation: 5, // Android shadow
    backgroundColor: '#f0f0f0',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  featuresContainer: {
    marginBottom: 20,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: 8,
  },
  featureIcon: {
    fontSize: 18,
    marginRight: 12,
    color: '#387C44',
  },
  featureText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
  footer: {
    marginTop: 'auto', 
    marginBottom: 20,
    gap: 12,
  },
  primaryButton: {
    backgroundColor: '#437C44', // Dark Green matching the UI
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  secondaryButton: {
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#387C44', // Green border for the outline button
  },
  secondaryButtonText: {
    color: '#387C44', // Green text matching border
    fontSize: 16,
    fontWeight: '600',
  },
});

export default LandingScreen;