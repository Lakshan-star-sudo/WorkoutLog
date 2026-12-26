import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  createWorkout,
  getCompletedWorkouts,
  getUnfinishedWorkout,
} from '../db/database';
import { formatDateTime, formatDuration } from '../utils/format';

// Picks a simple default name based on the current time of day.
function getDefaultWorkoutName() {
  const hour = new Date().getHours();
  if (hour < 12) {
    return 'Morning Workout';
  }
  if (hour < 17) {
    return 'Afternoon Workout';
  }
  return 'Evening Workout';
}

export default function HistoryScreen({ navigation }) {
  const [unfinishedWorkout, setUnfinishedWorkout] = useState(null);
  const [completedWorkouts, setCompletedWorkouts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);

  const loadWorkouts = useCallback(async () => {
    try {
      const unfinished = await getUnfinishedWorkout();
      const completed = await getCompletedWorkouts();
      setUnfinishedWorkout(unfinished ?? null);
      setCompletedWorkouts(completed);
    } catch (error) {
      console.error('Failed to load workouts:', error);
      Alert.alert('Error', 'Could not load your workouts.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Reload every time this screen comes into focus.
  useFocusEffect(
    useCallback(() => {
      loadWorkouts();
    }, [loadWorkouts])
  );

  async function handleStartWorkout() {
    if (isCreating) {
      return;
    }

    setIsCreating(true);
    try {
      const newId = await createWorkout(getDefaultWorkoutName());
      navigation.navigate('ActiveWorkout', { workoutId: newId });
    } catch (error) {
      console.error('Failed to create workout:', error);
      Alert.alert('Error', 'Could not start a new workout.');
    } finally {
      setIsCreating(false);
    }
  }

  function handleResumeWorkout() {
    navigation.navigate('ActiveWorkout', {
      workoutId: unfinishedWorkout.id,
    });
  }

  const isBusy = isLoading || isCreating;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Workout History</Text>

      <Pressable
        style={({ pressed }) => [
          styles.button,
          isBusy && styles.buttonDisabled,
          pressed && styles.buttonPressed,
        ]}
        disabled={isBusy}
        onPress={unfinishedWorkout ? handleResumeWorkout : handleStartWorkout}
      >
        <Text style={styles.buttonText}>
          {isCreating
            ? 'Starting...'
            : unfinishedWorkout
              ? 'Resume Workout'
              : 'Start Workout'}
        </Text>
      </Pressable>

      <FlatList
        style={styles.list}
        data={completedWorkouts}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            onPress={() =>
              navigation.navigate('WorkoutDetails', { workoutId: item.id })
            }
          >
            <Text style={styles.cardTitle}>{item.name}</Text>
            <Text style={styles.cardMeta}>{formatDateTime(item.started_at)}</Text>
            <Text style={styles.cardMeta}>
              {formatDuration(item.started_at, item.finished_at)}
            </Text>
          </Pressable>
        )}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator size="small" color="#2563eb" />
          ) : (
            <Text style={styles.emptyText}>No completed workouts yet.</Text>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#2563eb',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
    marginBottom: 16,
  },
  buttonPressed: {
    opacity: 0.7,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  list: {
    flex: 1,
    width: '100%',
  },
  card: {
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  cardPressed: {
    opacity: 0.7,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 4,
  },
  cardMeta: {
    fontSize: 14,
    color: '#555',
  },
  emptyText: {
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
    marginTop: 24,
  },
});
