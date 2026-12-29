import React, { useContext, useEffect, useState } from 'react';
import { View, ActivityIndicator, StatusBar, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

// Context
import { AuthProvider, AuthContext } from './src/context/AuthContext';
import { ObservationProvider } from './src/context/ObservationContext';

import SystemNavigationBar from 'react-native-system-navigation-bar';

// Video Splash Screen Component
import VideoSplashScreen from './src/assets/VideoSplashScreen';

// Navigators
import AuthStack from './src/navigation/AuthStack';
import MainTabNavigator from './src/navigation/MainTabNavigator';

// Screens
import BirdDetailScreen from './src/screens/directory/BirdDetailScreen';
import ObservationModeScreen from './src/screens/observation/ObservationModeScreen';
import SelectSpeciesScreen from './src/screens/observation/random/SelectSpeciesScreen';
import AddDetailsScreen from './src/screens/observation/random/AddDetailsScreen';
import SuccessScreen from './src/screens/observation/random/SuccessScreen';
import CensusSetupScreen from './src/screens/observation/census/CensusSetupScreen';

import PointCountMode from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/dashboard/PointCountMode.js';
import TotalCountMode from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/dashboard/TotalCountMode.js';

import TotalCountScreen from './src/screens/observation/census/total_count/TotalCountScreen';
import PointCountScreen from './src/screens/observation/census/PointCountScreen';
import CensusSelectBirdScreen from './src/screens/observation/census/SelectBirdScreen';

import LogBirdDetailScreen from './src/screens/dashboard/LogBirdDetailScreen';

import AssignmentsScreen from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/dashboard/AssignmentsScreen.js'; 
import AssignmentDetailScreen from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/dashboard/AssignmentDetailScreen.js'; 

import BirdIdWizardScreen from './src/screens/dashboard/BirdWizardScreen.js';
import SettingsScreen from './src/screens/dashboard/SettingsScreen';
import EditProfileScreen from '/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/screens/settings/EditProfileScreen.js'; 

const Stack = createNativeStackNavigator();

// Main Navigation Stack (Rendered once app flow is determined)
const MainNavigator = () => {
  return (
    <NavigationContainer>
      <StatusBar hidden={true} />
      <SafeAreaView style={styles.globalSafeArea} edges={['top', 'bottom']}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="MainApp" component={MainTabNavigator} />
          <Stack.Screen name="ObservationMode" component={ObservationModeScreen} />
          <Stack.Screen name="RandomObservation" component={SelectSpeciesScreen} />
          <Stack.Screen name="AddDetails" component={AddDetailsScreen} />
          <Stack.Screen name="PointCountMode" component={PointCountMode} options={{ gestureEnabled: false }} />
          <Stack.Screen name="TotalCountMode" component={TotalCountMode} options={{ gestureEnabled: false }} />
          <Stack.Screen name="CensusSetup" component={CensusSetupScreen} />
          <Stack.Screen name="PointCount" component={PointCountScreen} options={{ gestureEnabled: false }} />
          <Stack.Screen name="TotalCount" component={TotalCountScreen} options={{ gestureEnabled: false }} />
          <Stack.Screen name="CensusSelectBird" component={CensusSelectBirdScreen} options={{ presentation: 'modal' }} />
          <Stack.Screen name="LogDetail" component={LogBirdDetailScreen} />
          <Stack.Screen name="BirdIdWizard" component={BirdIdWizardScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="EditProfile" component={EditProfileScreen} />
          <Stack.Screen name="Assignments" component={AssignmentsScreen} options={{ headerShown: false }} />
          <Stack.Screen name="AssignmentDetail" component={AssignmentDetailScreen} options={{ headerShown: false }} />
          <Stack.Screen name="ObservationSuccess" component={SuccessScreen} options={{ gestureEnabled: false }} />
          <Stack.Screen name="BirdDetail" component={BirdDetailScreen} options={{ presentation: 'card', animation: 'slide_from_right' }} />
        </Stack.Navigator>
      </SafeAreaView>
    </NavigationContainer>
  );
};

// Auth Navigation Stack (When logged out)
const AuthNavigator = () => {
  return (
    <NavigationContainer>
      <StatusBar hidden={true} />
      <SafeAreaView style={styles.globalSafeArea} edges={['top', 'bottom']}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Auth" component={AuthStack} />
        </Stack.Navigator>
      </SafeAreaView>
    </NavigationContainer>
  );
};

// Root Flow Controller that checks login state and splash status
const RootAppContainer = () => {
  const { isLoading, userToken } = useContext(AuthContext);
  const [isSplashFinished, setIsSplashFinished] = useState(false);

  useEffect(() => {
    SystemNavigationBar.navigationShow();
    SystemNavigationBar.stickyImmersive();
  }, []);

  // 1. Show loading indicator while checking auth token from storage
  if (isLoading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#387C44" />
      </View>
    );
  }

  // 2. If the user is logged out (userToken === null) AND the splash video hasn't played yet, show the video
  if (userToken === null && !isSplashFinished) {
    return (
      <VideoSplashScreen 
        onFinish={() => setIsSplashFinished(true)} 
      />
    );
  }

  // 3. If user is logged in OR splash video has finished playing, route accordingly
  return userToken !== null ? <MainNavigator /> : <AuthNavigator />;
};

const styles = StyleSheet.create({
  globalSafeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  }
});

const App = () => {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ObservationProvider>
          <RootAppContainer />
        </ObservationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
};

export default App;