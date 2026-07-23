import AsyncStorage from "@react-native-async-storage/async-storage";
import { CalendarRepository, CalendarSnapshot } from "./calendarRepository";

const STORAGE_KEY = "small-circle-calendar-v2";

export const localCalendarRepository: CalendarRepository = {
  async load() {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as CalendarSnapshot : null;
  },
  async save(snapshot) {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }
};
