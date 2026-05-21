import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { CommonActions } from '@react-navigation/native';

const SuccessScreen = ({ navigation }) => {
  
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
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <MaterialCommunityIcons name="check" size={50} color="#fff" />
        </View>
        <Text style={styles.title}>Observation Logged!</Text>
        <Text style={styles.subtitle}>
          Thank you for contributing to wetland conservation.
        </Text>
      </View>

      <TouchableOpacity 
        style={styles.button} 
        onPress={handleGoHome} // ➤ Updated Handler
      >
        <Text style={styles.buttonText}>Back to Home</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#fff', 
    padding: 30, 
    justifyContent: 'center' 
  },
  content: { 
    alignItems: 'center', 
    marginBottom: 50 
  },
  iconCircle: { 
    width: 100, 
    height: 100, 
    borderRadius: 50, 
    backgroundColor: '#387C44', 
    justifyContent: 'center', 
    alignItems: 'center', 
    marginBottom: 20 
  },
  title: { 
    fontSize: 24, 
    fontWeight: 'bold', 
    color: '#111827', 
    marginBottom: 10 
  },
  subtitle: { 
    fontSize: 16, 
    color: '#6B7280', 
    textAlign: 'center', 
    lineHeight: 24 
  },
  button: { 
    backgroundColor: '#F3F4F6', 
    padding: 18, 
    borderRadius: 30, 
    alignItems: 'center' 
  },
  buttonText: { 
    color: '#374151', 
    fontSize: 16, 
    fontWeight: 'bold' 
  },
});

export default SuccessScreen;