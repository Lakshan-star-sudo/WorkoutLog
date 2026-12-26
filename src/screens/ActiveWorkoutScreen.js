import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  deleteSet,
  deleteWorkout,
  finishWorkout,
  getExercises,
  getSetsForWorkout,
  getWorkoutById,
  saveSet,
  setWorkoutRestEnd,
} from '../db/database';
import { formatDateTime, formatTimer } from '../utils/format';
import {
  cancelRestNotifications,
  scheduleRestNotification,
} from '../utils/timerNotifications';
import { validateSetInput } from '../utils/validation';

// Groups saved set rows into exercise cards, keeping the order in which
// exercises first appear in the query result.
function groupSetsByExercise(savedSets) {
  const grouped = new Map();

  for (const row of savedSets) {
    if (!grouped.has(row.exercise_id)) {
      grouped.set(row.exercise_id, {
        exerciseId: row.exercise_id,
        name: row.exercise_name,
        isBodyweight: row.is_bodyweight === 1,
        sets: [],
      });
    }

    grouped.get(row.exercise_id).sets.push({
      localKey: `db-${row.id}`,
      dbId: row.id,
      setOrder: row.set_order,
      weightText: row.weight_kg != null ? String(row.weight_kg) : '',
      repsText: String(row.reps),
      completed: true,
      saving: false,
    });
  }

  return Array.from(grouped.values());
}

function formatSavedSet(set, isBodyweight) {
  if (isBodyweight) {
    return `${set.repsText} reps  ✓`;
  }
  return `${set.weightText} kg × ${set.repsText}  ✓`;
}

function calcSecondsLeft(endAt) {
  return Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
}

export default function ActiveWorkoutScreen({ navigation, route }) {
  const workoutId = route.params?.workoutId;
  const [workout, setWorkout] = useState(null);
  const [allExercises, setAllExercises] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isWorking, setIsWorking] = useState(false);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [restEndsAt, setRestEndsAt] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [showRestDone, setShowRestDone] = useState(false);
  const [notificationsUnavailable, setNotificationsUnavailable] =
    useState(false);
  const localKeyCounter = useRef(0);
  const restDoneHandledRef = useRef(false);

  useEffect(() => {
    async function loadData() {
      if (workoutId == null) {
        setIsLoading(false);
        return;
      }

      try {
        const [foundWorkout, exerciseList, savedSets] = await Promise.all([
          getWorkoutById(workoutId),
          getExercises(),
          getSetsForWorkout(workoutId),
        ]);
        setWorkout(foundWorkout ?? null);
        setAllExercises(exerciseList);
        setExercises(groupSetsByExercise(savedSets));

        if (foundWorkout && foundWorkout.rest_ends_at != null) {
          if (foundWorkout.rest_ends_at > Date.now()) {
            restDoneHandledRef.current = false;
            setRestEndsAt(foundWorkout.rest_ends_at);
            setSecondsLeft(calcSecondsLeft(foundWorkout.rest_ends_at));
          } else {
            // The rest ended while we were away; clear the stale timestamp.
            await setWorkoutRestEnd(workoutId, null);
          }
        }
      } catch (error) {
        console.error('Failed to load workout:', error);
        Alert.alert('Error', 'Could not load this workout.');
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [workoutId]);

  const finishRestTimer = useCallback(async () => {
    if (restDoneHandledRef.current) {
      return;
    }
    restDoneHandledRef.current = true;

    setRestEndsAt(null);
    setSecondsLeft(0);
    setShowRestDone(true);
    Vibration.vibrate(400);

    if (workoutId == null) {
      return;
    }

    try {
      await setWorkoutRestEnd(workoutId, null);
    } catch (error) {
      console.error('Failed to clear rest timer:', error);
      Alert.alert('Error', 'Could not update the rest timer.');
    }
  }, [workoutId]);

  // Countdown loop while a rest timer is active. Only the interval is cleaned
  // up on unmount; the DB timestamp and notification keep running on Back.
  useEffect(() => {
    if (restEndsAt == null) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      const left = calcSecondsLeft(restEndsAt);

      if (left === 0) {
        finishRestTimer();
      } else {
        setSecondsLeft(left);
      }
    }, 500);

    return () => clearInterval(intervalId);
  }, [restEndsAt, finishRestTimer]);

  // Recalculate immediately when returning from the background.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' || restEndsAt == null) {
        return;
      }

      const left = calcSecondsLeft(restEndsAt);

      if (left === 0) {
        finishRestTimer();
      } else {
        setSecondsLeft(left);
      }
    });

    return () => subscription.remove();
  }, [restEndsAt, finishRestTimer]);

  // Hide the "Rest done!" message after a short moment.
  useEffect(() => {
    if (!showRestDone) {
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      setShowRestDone(false);
    }, 3000);

    return () => clearTimeout(timeoutId);
  }, [showRestDone]);

  async function handleStartRestTimer(seconds) {
    if (workoutId == null) {
      return;
    }

    const endTime = Date.now() + seconds * 1000;

    setShowRestDone(false);

    try {
      await setWorkoutRestEnd(workoutId, endTime);
    } catch (error) {
      console.error('Failed to start rest timer:', error);
      Alert.alert('Error', 'Could not start the rest timer.');
      return;
    }

    restDoneHandledRef.current = false;
    setRestEndsAt(endTime);
    setSecondsLeft(calcSecondsLeft(endTime));

    const scheduled = await scheduleRestNotification(seconds);
    setNotificationsUnavailable(!scheduled);
  }

  async function handleCancelRestTimer() {
    if (workoutId == null) {
      return;
    }

    await cancelRestNotifications();

    try {
      await setWorkoutRestEnd(workoutId, null);
      restDoneHandledRef.current = true;
      setRestEndsAt(null);
      setSecondsLeft(0);
      setShowRestDone(false);
    } catch (error) {
      console.error('Failed to cancel rest timer:', error);
      Alert.alert('Error', 'Could not cancel the rest timer.');
    }
  }

  function createDraftSet() {
    localKeyCounter.current += 1;
    return {
      localKey: `local-${localKeyCounter.current}`,
      dbId: null,
      setOrder: null,
      weightText: '',
      repsText: '',
      completed: false,
      saving: false,
    };
  }

  function updateSet(exerciseId, localKey, changes) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.exerciseId !== exerciseId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) =>
                s.localKey === localKey ? { ...s, ...changes } : s
              ),
            }
      )
    );
  }

  function handleSelectExercise(exercise) {
    const alreadyAdded = exercises.some(
      (ex) => ex.exerciseId === exercise.id
    );
    if (alreadyAdded) {
      return;
    }

    const draftSet = createDraftSet();
    setExercises((prev) => [
      ...prev,
      {
        exerciseId: exercise.id,
        name: exercise.name,
        isBodyweight: exercise.is_bodyweight === 1,
        sets: [draftSet],
      },
    ]);
    setIsModalVisible(false);
  }

  function handleAddSet(exerciseId) {
    const draftSet = createDraftSet();
    setExercises((prev) =>
      prev.map((ex) =>
        ex.exerciseId === exerciseId
          ? { ...ex, sets: [...ex.sets, draftSet] }
          : ex
      )
    );
  }

  function handleRemoveDraftSet(exerciseId, localKey) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.exerciseId === exerciseId
          ? { ...ex, sets: ex.sets.filter((s) => s.localKey !== localKey) }
          : ex
      )
    );
  }

  function handleRemoveExercise(exerciseId) {
    setExercises((prev) =>
      prev.filter((ex) =>
        ex.exerciseId !== exerciseId
          ? true
          : !ex.sets.some((s) => s.completed)
      )
    );
  }

  async function handleDoneSet(exerciseId, localKey) {
    if (workoutId == null) {
      return;
    }

    const exercise = exercises.find((ex) => ex.exerciseId === exerciseId);
    if (!exercise) {
      return;
    }

    const set = exercise.sets.find((s) => s.localKey === localKey);
    if (!set || set.saving) {
      return;
    }

    const result = validateSetInput({
      weightText: set.weightText,
      repsText: set.repsText,
      isBodyweight: exercise.isBodyweight,
    });

    if (!result.ok) {
      Alert.alert('Invalid set', result.error);
      return;
    }

    const savedOrders = exercise.sets
      .filter((s) => s.completed)
      .map((s) => s.setOrder);
    const nextSetOrder =
      savedOrders.length > 0 ? Math.max(...savedOrders) + 1 : 1;

    updateSet(exerciseId, localKey, { saving: true });

    try {
      const newSetId = await saveSet({
        workoutId,
        exerciseId,
        setOrder: nextSetOrder,
        weightKg: result.weightKg,
        reps: result.reps,
      });

      updateSet(exerciseId, localKey, {
        dbId: newSetId,
        setOrder: nextSetOrder,
        weightText: exercise.isBodyweight ? '' : String(result.weightKg),
        repsText: String(result.reps),
        completed: true,
        saving: false,
      });
    } catch (error) {
      console.error('Failed to save set:', error);
      Alert.alert('Error', 'Could not save the set.');
      updateSet(exerciseId, localKey, { saving: false });
    }
  }

  async function handleDeleteSet(exerciseId, set) {
    if (set.dbId == null || set.saving) {
      return;
    }

    updateSet(exerciseId, set.localKey, { saving: true });

    try {
      await deleteSet(set.dbId);
      setExercises((prev) =>
        prev.map((ex) =>
          ex.exerciseId === exerciseId
            ? {
                ...ex,
                sets: ex.sets.filter((s) => s.localKey !== set.localKey),
              }
            : ex
        )
      );
    } catch (error) {
      console.error('Failed to delete set:', error);
      Alert.alert('Error', 'Could not delete the set.');
      updateSet(exerciseId, set.localKey, { saving: false });
    }
  }

  async function doFinishWorkout() {
    if (isWorking) {
      return;
    }

    setIsWorking(true);
    try {
      await cancelRestNotifications();
      await setWorkoutRestEnd(workoutId, null);
      await finishWorkout(workoutId);
      navigation.goBack();
    } catch (error) {
      console.error('Failed to finish workout:', error);
      Alert.alert('Error', 'Could not finish the workout.');
      setIsWorking(false);
    }
  }

  function handleFinish() {
    if (isWorking) {
      return;
    }

    const hasUnsavedSets = exercises.some((ex) =>
      ex.sets.some((s) => !s.completed)
    );

    if (hasUnsavedSets) {
      Alert.alert(
        'Unsaved sets',
        'Unsaved sets will not be saved. Finish anyway?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Finish', onPress: doFinishWorkout },
        ]
      );
      return;
    }

    doFinishWorkout();
  }

  function handleDiscard() {
    if (isWorking) {
      return;
    }

    Alert.alert(
      'Discard Workout',
      'This will permanently delete this workout. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            setIsWorking(true);
            try {
              await cancelRestNotifications();
              await setWorkoutRestEnd(workoutId, null);
              await deleteWorkout(workoutId);
              navigation.goBack();
            } catch (error) {
              console.error('Failed to discard workout:', error);
              Alert.alert('Error', 'Could not discard the workout.');
              setIsWorking(false);
            }
          },
        },
      ]
    );
  }

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (workoutId == null) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>No workout selected</Text>
        <Text style={styles.subtitle}>
          Go back and start a workout from History.
        </Text>
      </View>
    );
  }

  if (!workout) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Workout not found</Text>
        <Text style={styles.subtitle}>
          It may have been finished or discarded.
        </Text>
      </View>
    );
  }

  const anySaving = exercises.some((ex) =>
    ex.sets.some((s) => s.saving)
  );
  const timerActive = restEndsAt != null;

  return (
    <View style={styles.screen}>
      <View style={styles.timerCard}>
        <View style={styles.timerTopRow}>
          <Text style={styles.timerTitle}>Rest Timer</Text>
          <Text style={styles.timerCountdown}>
            {formatTimer(secondsLeft)}
          </Text>
        </View>

        {showRestDone && (
          <Text style={styles.restDoneText}>Rest done!</Text>
        )}

        <View style={styles.timerButtonsRow}>
          <Pressable
            style={({ pressed }) => [
              styles.timerPresetButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={() => handleStartRestTimer(60)}
          >
            <Text style={styles.timerPresetText}>60s</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.timerPresetButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={() => handleStartRestTimer(90)}
          >
            <Text style={styles.timerPresetText}>90s</Text>
          </Pressable>

          {timerActive && (
            <Pressable
              style={({ pressed }) => [
                styles.cancelTimerButton,
                pressed && styles.buttonPressed,
              ]}
              onPress={handleCancelRestTimer}
            >
              <Text style={styles.cancelTimerText}>Cancel</Text>
            </Pressable>
          )}
        </View>

        {notificationsUnavailable && (
          <Text style={styles.notificationsNote}>
            Notifications off — timer still runs while open.
          </Text>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>{workout.name}</Text>
        <Text style={styles.subtitle}>
          Started at {formatDateTime(workout.started_at)}
        </Text>

        {exercises.length === 0 && (
          <Text style={styles.emptyText}>
            No exercises added yet. Tap "+ Add Exercise" to begin.
          </Text>
        )}

        {exercises.map((exercise) => {
          const savedCount = exercise.sets.filter((s) => s.completed).length;
          const cardSaving = exercise.sets.some((s) => s.saving);

          return (
            <View key={exercise.exerciseId} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle}>{exercise.name}</Text>
                  {exercise.isBodyweight && (
                    <Text style={styles.bodyweightBadge}>Bodyweight</Text>
                  )}
                </View>

                {savedCount === 0 && (
                  <Pressable
                    onPress={() => handleRemoveExercise(exercise.exerciseId)}
                    disabled={cardSaving}
                    hitSlop={8}
                  >
                    <Text
                      style={[
                        styles.removeText,
                        cardSaving && styles.textDisabled,
                      ]}
                    >
                      Remove
                    </Text>
                  </Pressable>
                )}
              </View>

              {exercise.sets.map((set, index) =>
                set.completed ? (
                  <View key={set.localKey} style={styles.savedRow}>
                    <Text style={styles.savedText}>
                      Set {index + 1}:{' '}
                      {formatSavedSet(set, exercise.isBodyweight)}
                    </Text>
                    <Pressable
                      onPress={() =>
                        handleDeleteSet(exercise.exerciseId, set)
                      }
                      disabled={set.saving}
                      hitSlop={8}
                    >
                      <Text
                        style={[
                          styles.deleteText,
                          set.saving && styles.textDisabled,
                        ]}
                      >
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View key={set.localKey} style={styles.draftRow}>
                    <Text style={styles.setLabel}>Set {index + 1}</Text>

                    {exercise.isBodyweight ? (
                      <Text style={styles.bwLabel}>BW</Text>
                    ) : (
                      <TextInput
                        style={styles.input}
                        value={set.weightText}
                        onChangeText={(text) =>
                          updateSet(exercise.exerciseId, set.localKey, {
                            weightText: text,
                          })
                        }
                        keyboardType="decimal-pad"
                        placeholder="kg"
                        placeholderTextColor="#9ca3af"
                        editable={!set.saving}
                      />
                    )}

                    <TextInput
                      style={styles.input}
                      value={set.repsText}
                      onChangeText={(text) =>
                        updateSet(exercise.exerciseId, set.localKey, {
                          repsText: text,
                        })
                      }
                      keyboardType="number-pad"
                      placeholder="reps"
                      placeholderTextColor="#9ca3af"
                      editable={!set.saving}
                    />

                    <Pressable
                      style={({ pressed }) => [
                        styles.doneButton,
                        set.saving && styles.buttonDisabled,
                        pressed && styles.buttonPressed,
                      ]}
                      disabled={set.saving}
                      onPress={() =>
                        handleDoneSet(exercise.exerciseId, set.localKey)
                      }
                    >
                      <Text style={styles.doneButtonText}>
                        {set.saving ? '...' : 'Done'}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.removeDraftButton}
                      disabled={set.saving}
                      onPress={() =>
                        handleRemoveDraftSet(
                          exercise.exerciseId,
                          set.localKey
                        )
                      }
                      hitSlop={8}
                    >
                      <Text style={styles.removeDraftText}>×</Text>
                    </Pressable>
                  </View>
                )
              )}

              <Pressable
                style={({ pressed }) => [
                  styles.addSetButton,
                  pressed && styles.buttonPressed,
                ]}
                onPress={() => handleAddSet(exercise.exerciseId)}
              >
                <Text style={styles.addSetText}>+ Add Set</Text>
              </Pressable>
            </View>
          );
        })}

        <Pressable
          style={({ pressed }) => [
            styles.addExerciseButton,
            pressed && styles.buttonPressed,
          ]}
          onPress={() => setIsModalVisible(true)}
        >
          <Text style={styles.addExerciseText}>+ Add Exercise</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.button,
            (isWorking || anySaving) && styles.buttonDisabled,
            pressed && styles.buttonPressed,
          ]}
          disabled={isWorking || anySaving}
          onPress={handleFinish}
        >
          <Text style={styles.buttonText}>Finish Workout</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.discardButton,
            (isWorking || anySaving) && styles.buttonDisabled,
            pressed && styles.buttonPressed,
          ]}
          disabled={isWorking || anySaving}
          onPress={handleDiscard}
        >
          <Text style={styles.discardButtonText}>Discard Workout</Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={isModalVisible}
        animationType="slide"
        onRequestClose={() => setIsModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <Text style={styles.modalTitle}>Add Exercise</Text>

          <FlatList
            style={styles.modalList}
            data={allExercises}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => {
              const isAdded = exercises.some(
                (ex) => ex.exerciseId === item.id
              );
              const isBodyweight = item.is_bodyweight === 1;

              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.modalRow,
                    isAdded && styles.modalRowDisabled,
                    pressed && !isAdded && styles.buttonPressed,
                  ]}
                  disabled={isAdded}
                  onPress={() => handleSelectExercise(item)}
                >
                  <Text style={styles.modalExerciseName}>{item.name}</Text>
                  <View style={styles.modalLabels}>
                    {isBodyweight && (
                      <Text style={styles.bodyweightBadge}>Bodyweight</Text>
                    )}
                    {isAdded && <Text style={styles.addedLabel}>Added</Text>}
                  </View>
                </Pressable>
              );
            }}
          />

          <Pressable
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={() => setIsModalVisible(false)}
          >
            <Text style={styles.closeButtonText}>Close</Text>
          </Pressable>
        </SafeAreaView>
      </Modal>
    </View>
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
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  timerCard: {
    backgroundColor: '#f9fafb',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  timerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timerTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  timerCountdown: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2563eb',
  },
  restDoneText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#166534',
    marginTop: 2,
  },
  timerButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  timerPresetButton: {
    backgroundColor: '#2563eb',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 6,
    marginRight: 8,
  },
  timerPresetText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  cancelTimerButton: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#dc2626',
  },
  cancelTimerText: {
    color: '#dc2626',
    fontSize: 14,
    fontWeight: '600',
  },
  notificationsNote: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 6,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
    marginTop: 24,
  },
  card: {
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    flex: 1,
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginRight: 8,
  },
  bodyweightBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1d4ed8',
    backgroundColor: '#dbeafe',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  removeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#dc2626',
  },
  textDisabled: {
    opacity: 0.4,
  },
  draftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  setLabel: {
    width: 46,
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  input: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontSize: 15,
    marginRight: 6,
  },
  bwLabel: {
    flex: 1,
    marginRight: 6,
    paddingVertical: 7,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: '#6b7280',
  },
  doneButton: {
    backgroundColor: '#2563eb',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginRight: 4,
  },
  doneButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  removeDraftButton: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  removeDraftText: {
    fontSize: 22,
    lineHeight: 24,
    color: '#6b7280',
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ecfdf5',
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  savedText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: '#166534',
    marginRight: 8,
  },
  deleteText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#dc2626',
  },
  addSetButton: {
    marginTop: 2,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#2563eb',
    borderStyle: 'dashed',
  },
  addSetText: {
    color: '#2563eb',
    fontSize: 14,
    fontWeight: '600',
  },
  addExerciseButton: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2563eb',
    alignItems: 'center',
  },
  addExerciseText: {
    color: '#2563eb',
    fontSize: 16,
    fontWeight: '600',
  },
  button: {
    backgroundColor: '#2563eb',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 12,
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
  discardButton: {
    backgroundColor: '#fff',
    borderColor: '#dc2626',
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
  },
  discardButtonText: {
    color: '#dc2626',
    fontSize: 16,
    fontWeight: '600',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: 24,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 16,
  },
  modalList: {
    flex: 1,
  },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  modalRowDisabled: {
    opacity: 0.5,
  },
  modalExerciseName: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '500',
    marginRight: 8,
  },
  modalLabels: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  addedLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#555',
    marginLeft: 6,
  },
  closeButton: {
    backgroundColor: '#2563eb',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 12,
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
