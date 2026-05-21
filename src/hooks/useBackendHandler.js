import { useEffect } from 'react';
import { BackHandler, Alert } from 'react-native';

export const useBlockBack = (shouldBlock = true, alertMessage = "") => {
  useEffect(() => {
    // If shouldBlock is false, don't do anything
    if (!shouldBlock) return;

    const onBackPress = () => {
      // If there is a message, show an alert
      if (alertMessage) {
        Alert.alert("Hold on!", alertMessage, [
          { text: "Stay", style: "cancel", onPress: () => {} },
          { text: "Leave", style: "destructive", onPress: () => BackHandler.exitApp() } // Or navigate back manually
        ]);
      }
      // RETURN TRUE tells Android: "I handled this, don't do the default back action"
      return true; 
    };

    // Add listener
    BackHandler.addEventListener('hardwareBackPress', onBackPress);

    // Remove listener when screen unmounts
    return () => BackHandler.removeEventListener('hardwareBackPress', onBackPress);
  }, [shouldBlock, alertMessage]);
};