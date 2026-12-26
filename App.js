import { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import HistoryScreen from './src/screens/HistoryScreen';
import ActiveWorkoutScreen from './src/screens/ActiveWorkoutScreen';
import WorkoutDetailsScreen from './src/screens/WorkoutDetailsScreen';
import { getExercises, initDatabase } from './src/db/database';
import { configureNotifications } from './src/utils/timerNotifications';

const Stack = createNativeStackNavigator();

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState(null);

  useEffect(() => {
    async function setupDatabase() {
      try {
        await initDatabase();
        const exercises = await getExercises();
        console.log(`DB ready - exercises count: ${exercises.length}`);
        await configureNotifications();
        setDbReady(true);
      } catch (error) {
        console.error('Database setup failed:', error);
        setDbError(error.message || String(error));
      }
    }

    setupDatabase();
  }, []);

  if (dbError) {
    return (
      <View style={styles.centered}>
        <StatusBar style="auto" />
        <Text style={styles.errorTitle}>Database error</Text>
        <Text style={styles.errorMessage}>{dbError}</Text>
      </View>
    );
  }

  if (!dbReady) {
    return (
      <View style={styles.centered}>
        <StatusBar style="auto" />
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="History">
        <Stack.Screen
          name="History"
          component={HistoryScreen}
          options={{ title: 'History' }}
        />
        <Stack.Screen
          name="ActiveWorkout"
          component={ActiveWorkoutScreen}
          options={{ title: 'Active Workout' }}
        />
        <Stack.Screen
          name="WorkoutDetails"
          component={WorkoutDetailsScreen}
          options={{ title: 'Workout Details' }}
        />
      </Stack.Navigator>
      <StatusBar style="auto" />
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#555',
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#b91c1c',
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
  },
});
