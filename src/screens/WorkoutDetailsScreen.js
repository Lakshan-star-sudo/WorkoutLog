import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  deleteWorkout,
  getSetsForWorkout,
  getWorkoutById,
} from '../db/database';
import { formatDateTime, formatDuration } from '../utils/format';
import {
  buildWorkoutSummary,
  formatVolume,
  roundWeight,
} from '../utils/workoutSummary';

export default function WorkoutDetailsScreen({ navigation, route }) {
  const workoutId = route.params?.workoutId;
  const [workout, setWorkout] = useState(null);
  const [savedSets, setSavedSets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    async function loadWorkout() {
      if (workoutId == null) {
        setIsLoading(false);
        return;
      }

      try {
        const [foundWorkout, foundSets] = await Promise.all([
          getWorkoutById(workoutId),
          getSetsForWorkout(workoutId),
        ]);
        setWorkout(foundWorkout ?? null);
        setSavedSets(foundSets);
      } catch (error) {
        console.error('Failed to load workout details:', error);
        Alert.alert('Error', 'Could not load workout details.');
      } finally {
        setIsLoading(false);
      }
    }

    loadWorkout();
  }, [workoutId]);

  async function handleDeleteWorkout() {
    if (isDeleting) {
      return;
    }

    setIsDeleting(true);
    try {
      await deleteWorkout(workoutId);
      navigation.goBack();
    } catch (error) {
      console.error('Failed to delete workout:', error);
      Alert.alert('Error', 'Could not delete this workout.');
      setIsDeleting(false);
    }
  }

  function handleDeletePress() {
    Alert.alert(
      'Delete workout?',
      'This will permanently delete this workout and all its saved sets.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: handleDeleteWorkout,
        },
      ]
    );
  }

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (workoutId == null) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>No workout selected</Text>
        <Text style={styles.subtitle}>Go back and pick a workout from History.</Text>
      </View>
    );
  }

  if (!workout) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Workout not found</Text>
        <Text style={styles.subtitle}>It may have been deleted.</Text>
      </View>
    );
  }

  const summary = buildWorkoutSummary(savedSets);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.summaryCard}>
        <Text style={styles.workoutName}>{workout.name}</Text>
        <Text style={styles.meta}>{formatDateTime(workout.started_at)}</Text>
        <Text style={styles.meta}>
          Duration:{' '}
          {workout.finished_at != null
            ? formatDuration(workout.started_at, workout.finished_at)
            : 'In progress'}
        </Text>
        <Text style={styles.meta}>Total saved sets: {summary.totalSets}</Text>

        {summary.hasWeighted && (
          <Text style={styles.totalText}>
            Total volume: {formatVolume(summary.totalVolume)}
          </Text>
        )}
        {summary.hasBodyweight && (
          <Text style={styles.totalText}>
            Bodyweight reps: {summary.totalBodyweightReps}
          </Text>
        )}
      </View>

      <Text style={styles.sectionTitle}>Exercise Breakdown</Text>

      {summary.exercises.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No sets were logged in this workout.
          </Text>
        </View>
      ) : (
        summary.exercises.map((exercise) => (
          <View key={exercise.exerciseId} style={styles.exerciseCard}>
            <View style={styles.exerciseHeader}>
              <Text style={styles.exerciseName}>{exercise.name}</Text>
              {exercise.isBodyweight && (
                <Text style={styles.bodyweightPill}>Bodyweight</Text>
              )}
            </View>

            <Text style={styles.exerciseMetric}>
              {exercise.isBodyweight
                ? `Total reps: ${exercise.totalReps}`
                : `Volume: ${formatVolume(exercise.totalVolume)}`}
            </Text>

            {exercise.sets.map((set, index) => (
              <View
                key={set.id}
                style={[
                  styles.setRow,
                  index < exercise.sets.length - 1 && styles.setRowBorder,
                ]}
              >
                <Text style={styles.setLabel}>Set {index + 1}</Text>
                <Text style={styles.setValue}>
                  {exercise.isBodyweight
                    ? `${set.reps} reps`
                    : `${roundWeight(set.weight_kg ?? 0)} kg × ${set.reps}`}
                </Text>
              </View>
            ))}
          </View>
        ))
      )}

      <Pressable
        style={({ pressed }) => [
          styles.deleteButton,
          isDeleting && styles.deleteButtonDisabled,
          pressed && !isDeleting && styles.deleteButtonPressed,
        ]}
        disabled={isDeleting}
        onPress={handleDeletePress}
      >
        <Text style={styles.deleteButtonText}>
          {isDeleting ? 'Deleting...' : 'Delete Workout'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#555',
    textAlign: 'center',
  },
  summaryCard: {
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    padding: 16,
  },
  workoutName: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  meta: {
    fontSize: 15,
    color: '#555',
    marginBottom: 2,
  },
  totalText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 24,
    marginBottom: 12,
  },
  emptyCard: {
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    padding: 16,
  },
  emptyText: {
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
  },
  exerciseCard: {
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  exerciseName: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    marginRight: 8,
  },
  bodyweightPill: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1d4ed8',
    backgroundColor: '#dbeafe',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  exerciseMetric: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 10,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  setRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  setLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  setValue: {
    fontSize: 15,
    fontWeight: '500',
    color: '#111827',
  },
  deleteButton: {
    backgroundColor: '#dc2626',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  deleteButtonPressed: {
    opacity: 0.75,
  },
  deleteButtonDisabled: {
    opacity: 0.5,
  },
  deleteButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
