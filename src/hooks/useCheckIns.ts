import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { AccountId, Story } from "../prototypeData";

export type CheckInRating = "夯" | "NPC" | "拉";

export type CheckInRecord = {
  location: string;
  ratings: Partial<Record<AccountId, CheckInRating>>;
  photoUris: string[];
  notes?: Partial<Record<AccountId, string>>;
  userPhotoUris?: Partial<Record<AccountId, string[]>>;
};

const STORAGE_KEY = "small-circle-check-ins-v1";

const DEFAULT_LOCATIONS: Record<string, string> = {
  s1: "城市展览馆",
  s2: "滨河步道",
  s3: "巷口咖啡",
  s4: "家",
  s5: "沿江公园",
  s6: "通勤路上",
  s7: "南门早午餐",
  s8: "城南书店",
  s9: "光影影院"
};

const DEFAULT_RATINGS: Record<string, CheckInRating> = {
  s1: "夯",
  s2: "夯",
  s3: "NPC",
  s4: "NPC",
  s5: "夯",
  s6: "NPC",
  s7: "夯",
  s8: "夯",
  s9: "拉"
};

function defaultRecord(story: Story): CheckInRecord {
  return {
    location: DEFAULT_LOCATIONS[story.id] ?? "未填写地址",
    ratings: { [story.userId]: DEFAULT_RATINGS[story.id] ?? "NPC" },
    photoUris: [],
    notes: {},
    userPhotoUris: {}
  };
}

function normalizeRecord(story: Story, record: CheckInRecord & { rating?: CheckInRating }): CheckInRecord {
  return {
    location: record.location,
    photoUris: record.photoUris ?? [],
    ratings: record.ratings ?? { [story.userId]: record.rating ?? "NPC" },
    notes: record.notes ?? {},
    userPhotoUris: record.userPhotoUris ?? {}
  };
}

export function useCheckIns() {
  const [records, setRecords] = useState<Record<string, CheckInRecord>>({});

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setRecords(JSON.parse(raw) as Record<string, CheckInRecord>);
      })
      .catch(() => undefined);
  }, []);

  const getCheckIn = useCallback((story: Story) => {
    const record = records[story.id];
    return record ? normalizeRecord(story, record) : defaultRecord(story);
  }, [records]);

  const saveCheckIn = useCallback(async (storyId: string, record: CheckInRecord) => {
    const next = { ...records, [storyId]: record };
    setRecords(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, [records]);

  const deleteCheckIn = useCallback(async (storyId: string) => {
    const next = { ...records };
    delete next[storyId];
    setRecords(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, [records]);

  return { getCheckIn, saveCheckIn, deleteCheckIn };
}
