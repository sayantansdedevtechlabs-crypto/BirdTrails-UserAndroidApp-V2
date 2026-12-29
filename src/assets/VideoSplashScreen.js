import React, { useState } from 'react';
import { View, StyleSheet, StatusBar, Dimensions } from 'react-native';
import Video from 'react-native-video';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const VideoSplashScreen = ({ onFinish }) => {
  const [isVideoLoaded, setIsVideoLoaded] = useState(false);

  return (
    <View style={styles.container}>
      <StatusBar hidden={true} />
      <Video
        // Place your video file in your assets folder and reference it here, or use a remote URL
        source={require('/Users/sayantan_banerjee/Documents/EKW-Bird_Trail_App/BOTH/BirdTrailsApp/src/assets/loading_video.mp4')} 
        style={styles.video}
        resizeMode="cover"
        onLoad={() => setIsVideoLoaded(true)}
        onEnd={onFinish} // Triggers when the video finishes playing
        onError={(e) => {
          console.log("Video Loading Error: ", e);
          onFinish(); // Fallback: skip video if it fails to load
        }}
        repeat={false}
        audioOnly={false}
        ignoreSilentSwitch={"obey"}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000', // Black background while loading
    justifyContent: 'center',
    alignItems: 'center',
    margin:10,
  },
  video: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  },
});

export default VideoSplashScreen;