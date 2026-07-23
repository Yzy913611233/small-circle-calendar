import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { Story } from "../prototypeData";

export type PublishedStory = {
  date: string;
  story: Story;
};

const STORAGE_KEY = "small-circle-published-stories-v1";
const DELETED_STORAGE_KEY = "small-circle-deleted-story-ids-v1";

export function usePublishedStories() {
  const [publishedStories, setPublishedStories] = useState<PublishedStory[]>([]);
  const [deletedStoryIds, setDeletedStoryIds] = useState<string[]>([]);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(STORAGE_KEY),
      AsyncStorage.getItem(DELETED_STORAGE_KEY)
    ])
      .then(([publishedRaw, deletedRaw]) => {
        if (publishedRaw) setPublishedStories(JSON.parse(publishedRaw) as PublishedStory[]);
        if (deletedRaw) setDeletedStoryIds(JSON.parse(deletedRaw) as string[]);
      })
      .catch(() => undefined);
  }, []);

  const publishStory = useCallback(async (publishedStory: PublishedStory) => {
    const next = [publishedStory, ...publishedStories];
    setPublishedStories(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, [publishedStories]);

  const updatePublishedStory = useCallback(async (storyId: string, updates: Partial<PublishedStory>) => {
    const next = publishedStories.map((publishedStory) => {
      if (publishedStory.story.id !== storyId) return publishedStory;
      return {
        ...publishedStory,
        ...updates,
        story: {
          ...publishedStory.story,
          ...(updates.story ?? {})
        }
      };
    });
    setPublishedStories(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, [publishedStories]);

  const deletePublishedStory = useCallback(async (storyId: string) => {
    const nextPublished = publishedStories.filter(({ story }) => story.id !== storyId);
    const nextDeleted = [...new Set([...deletedStoryIds, storyId])];
    setPublishedStories(nextPublished);
    setDeletedStoryIds(nextDeleted);
    await AsyncStorage.multiSet([
      [STORAGE_KEY, JSON.stringify(nextPublished)],
      [DELETED_STORAGE_KEY, JSON.stringify(nextDeleted)]
    ]);
  }, [deletedStoryIds, publishedStories]);

  return { publishedStories, deletedStoryIds, publishStory, updatePublishedStory, deletePublishedStory };
}
