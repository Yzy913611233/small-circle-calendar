import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  GestureResponderHandlers,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle
} from "react-native";
import {
  Account,
  AccountId,
  DayPeriod,
  Story,
  StoryCategory,
  StoryDay,
  USER_PALETTE,
  initialAccounts,
  storyDays
} from "./src/prototypeData";
import { AvailabilityPerson } from "./src/domain/sharedCalendar";
import { CheckInRating, CheckInRecord, useCheckIns } from "./src/hooks/useCheckIns";
import { MahjongPlayerId, useMahjongScore } from "./src/hooks/useMahjongScore";
import { PublishedStory, usePublishedStories } from "./src/hooks/usePublishedStories";
import { useSharedCalendar } from "./src/hooks/useSharedCalendar";

type AppTab = "calendar" | "stories" | "profile";
type ConsensusKind = "hit" | "miss";

type CalendarDate = {
  key: string;
  day: number;
  inMonth: boolean;
};

const COLORS = {
  bg: "#0B0D10",
  surface: "#12151A",
  surfaceRaised: "#191D23",
  fg: "#F7F8FA",
  muted: "#8D949E",
  border: "rgba(247,248,250,0.13)",
  subtleBorder: "rgba(247,248,250,0.07)",
  accent: "#F7F8FA",
  accentSoft: "rgba(247,248,250,0.08)",
  accentBorder: "rgba(247,248,250,0.48)",
  danger: "#FF6B6B",
  night: "#222733"
};

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const MAHJONG_PLAYERS: { id: MahjongPlayerId; color: string }[] = [
  { id: "A", color: USER_PALETTE.a },
  { id: "B", color: USER_PALETTE.b },
  { id: "C", color: USER_PALETTE.c },
  { id: "D", color: USER_PALETTE.d }
];
const CHECK_IN_RATINGS: CheckInRating[] = ["夯", "NPC", "拉"];
const STORY_CATEGORIES: StoryCategory[] = ["美食", "住宿", "娱乐"];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function monthLabel(year: number, month: number) {
  return `${year}.${pad(month + 1)}`;
}

function readableDate(key: string) {
  const [, month, day] = key.split("-").map(Number);
  return `${month}月${day}日`;
}

function parseDateKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function liveStoryDays(days: StoryDay[], today: Date): StoryDay[] {
  if (!days.length) return [];
  const sourceAnchor = parseDateKey(days[0].id);
  const weekdayLabels = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

  return days.map((day) => {
    const sourceDate = parseDateKey(day.id);
    const offset = Math.round((Date.UTC(sourceDate.getFullYear(), sourceDate.getMonth(), sourceDate.getDate())
      - Date.UTC(sourceAnchor.getFullYear(), sourceAnchor.getMonth(), sourceAnchor.getDate())) / 86400000);
    const currentDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const currentKey = dateKey(currentDate);
    return {
      ...day,
      id: currentKey,
      label: offset === 0 ? "今天" : `${currentDate.getMonth() + 1}.${pad(currentDate.getDate())}`,
      subLabel: offset === 0 ? `${currentDate.getMonth() + 1}.${currentDate.getDate()}` : weekdayLabels[currentDate.getDay()]
    };
  });
}

function mergePublishedStories(days: StoryDay[], publishedStories: PublishedStory[], today: Date) {
  const merged = days.map((day) => ({ ...day, stories: [...day.stories] }));
  const weekdayLabels = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  publishedStories.forEach(({ date, story }) => {
    const existing = merged.find((day) => day.id === date);
    if (existing) {
      existing.stories.unshift(story);
      return;
    }
    const storyDate = parseDateKey(date);
    const todayDate = dateKey(today);
    merged.push({
      id: date,
      label: date === todayDate ? "今天" : `${storyDate.getMonth() + 1}.${pad(storyDate.getDate())}`,
      subLabel: date === todayDate ? `${storyDate.getMonth() + 1}.${storyDate.getDate()}` : weekdayLabels[storyDate.getDay()],
      stories: [story]
    });
  });
  return merged.sort((left, right) => right.id.localeCompare(left.id));
}

function getFiveWeekDates(year: number, month: number): CalendarDate[] {
  const first = new Date(year, month, 1);
  const mondayIndex = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - mondayIndex);
  return Array.from({ length: 35 }, (_, index) => {
    const current = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    return { key: dateKey(current), day: current.getDate(), inMonth: current.getMonth() === month };
  });
}

function mediaLabel(story: Story) {
  if (story.type === "music") return "音乐";
  if (story.mediaCount === 0) return "纯文字";
  return `${story.mediaCount} 张图`;
}

function compactMediaLabel(story: Story) {
  if (story.type === "music") return "音乐";
  if (story.mediaCount === 0) return "文字";
  return `${story.mediaCount}图`;
}

function storyColor(story: Story) {
  return USER_PALETTE[story.userId];
}

function storyParticipants(story: Story, accounts: Record<AccountId, Account>) {
  const ids = story.participantIds?.length ? story.participantIds : [story.userId];
  return ids.map((id) => accounts[id]).filter(Boolean);
}

function storyDateFromDays(storyId: string, days: StoryDay[]) {
  return days.find((day) => day.stories.some((story) => story.id === storyId))?.id ?? dateKey(new Date());
}

function storyCategory(story: Story): StoryCategory {
  if (story.category) return story.category;
  if (["s3", "s7", "s14"].includes(story.id)) return "美食";
  if (["s4", "s11"].includes(story.id)) return "住宿";
  return "娱乐";
}

function hasUserRecord(checkIn: CheckInRecord, userId: AccountId) {
  return Boolean(checkIn.ratings[userId] || checkIn.notes?.[userId] || checkIn.userPhotoUris?.[userId]?.length);
}

function consensusStories(days: StoryDay[], accounts: Record<AccountId, Account>, getCheckIn: (story: Story) => CheckInRecord, rating: CheckInRating) {
  const userIds = Object.keys(accounts) as AccountId[];
  return days.flatMap((day) => day.stories.map((story) => ({ day, story, checkIn: getCheckIn(story) })))
    .filter(({ checkIn }) => userIds.length > 0 && userIds.every((id) => checkIn.ratings[id] === rating));
}

function colorWithAlpha(hex: string, alpha: number) {
  const value = hex.replace("#", "");
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return `rgba(${red},${green},${blue},${alpha})`;
}

function SpectrumBand({ colors, style }: { colors: string[]; style?: StyleProp<ViewStyle> }) {
  const uniqueColors = [...new Set(colors)];
  return (
    <View style={[styles.spectrumBand, style]}>
      {(uniqueColors.length ? uniqueColors : ["rgba(247,248,250,0.14)"]).map((color) => (
        <View key={color} style={[styles.spectrumSegment, { backgroundColor: color }]} />
      ))}
    </View>
  );
}

function getInitialTab(): AppTab {
  if (Platform.OS !== "web") return "stories";
  const tab = new URLSearchParams(window.location.search).get("tab");
  return tab === "calendar" || tab === "profile" ? tab : "stories";
}

export default function App() {
  const [now, setNow] = useState(() => new Date());
  const todayKey = dateKey(now);
  const [activeTab, setActiveTab] = useState<AppTab>(getInitialTab);
  const { accounts, availability, toggleDate, save } = useSharedCalendar(initialAccounts);
  const { getCheckIn, saveCheckIn, deleteCheckIn } = useCheckIns();
  const { publishedStories, deletedStoryIds, publishStory, updatePublishedStory, deletePublishedStory } = usePublishedStories();
  const currentStoryDays = useMemo(() => (
    mergePublishedStories(liveStoryDays(storyDays, now), publishedStories, now)
      .map((day) => ({ ...day, stories: day.stories.filter((story) => !deletedStoryIds.includes(story.id)) }))
  ), [todayKey, publishedStories, deletedStoryIds]);
  const [activeAccountId, setActiveAccountId] = useState<AccountId>("a");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [period, setPeriod] = useState<DayPeriod>("day");
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [publishVisible, setPublishVisible] = useState(false);
  const [mahjongVisible, setMahjongVisible] = useState(false);
  const [consensusVisible, setConsensusVisible] = useState<ConsensusKind | null>(null);
  const [savedMessage, setSavedMessage] = useState("");
  const saveOpacity = useRef(new Animated.Value(0)).current;
  const displayedMonthRef = useRef({ year, month });
  displayedMonthRef.current = { year, month };

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const previousTodayKey = useRef(todayKey);
  useEffect(() => {
    if (previousTodayKey.current === todayKey) return;
    previousTodayKey.current = todayKey;
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSelectedDate(todayKey);
  }, [now, todayKey]);

  const dates = useMemo(() => getFiveWeekDates(year, month), [year, month]);
  const activeAccount = accounts[activeAccountId];
  const hitConsensus = useMemo(() => consensusStories(currentStoryDays, accounts, getCheckIn, "夯"), [currentStoryDays, accounts, getCheckIn]);
  const missConsensus = useMemo(() => consensusStories(currentStoryDays, accounts, getCheckIn, "拉"), [currentStoryDays, accounts, getCheckIn]);

  const selectedPeople = availability[selectedDate] ?? [];

  const changeMonth = (offset: number) => {
    const current = displayedMonthRef.current;
    const next = new Date(current.year, current.month + offset, 1);
    displayedMonthRef.current = { year: next.getFullYear(), month: next.getMonth() };
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  };

  const monthSwipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 24 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderRelease: (_, gesture) => {
        if (Math.abs(gesture.dx) > 48) changeMonth(gesture.dx > 0 ? -1 : 1);
      }
    })
  ).current;

  const toggleDraftDate = (key: string) => {
    toggleDate(activeAccountId, period, key);
    setSavedMessage("");
  };

  const saveAvailability = async () => {
    const count = accounts[activeAccountId][period].length;
    const didSave = await save();
    setSavedMessage(didSave
      ? `${activeAccount.label} 已保存${period === "day" ? "白天" : "夜晚"} ${count} 天`
      : "本地保存失败，请重试");
    Animated.sequence([
      Animated.timing(saveOpacity, { toValue: 1, duration: 150, useNativeDriver: Platform.OS !== "web" }),
      Animated.delay(450),
      Animated.timing(saveOpacity, { toValue: 0, duration: 160, useNativeDriver: Platform.OS !== "web" })
    ]).start();
    setTimeout(() => setEditVisible(false), 820);
  };

  return (
    <View style={styles.stage}>
      <StatusBar style="light" backgroundColor={COLORS.bg} />
      <SafeAreaView style={styles.appFrame}>
        <View style={styles.content}>
          {activeTab === "calendar" && (
            <CalendarPage
              accounts={accounts}
              activeAccountId={activeAccountId}
              accountMenuOpen={accountMenuOpen}
              availability={availability}
              dates={dates}
              month={month}
              selectedDate={selectedDate}
              selectedPeople={selectedPeople}
              todayKey={todayKey}
              year={year}
              monthSwipeHandlers={monthSwipe.panHandlers}
              onAccountMenuToggle={() => setAccountMenuOpen((open) => !open)}
              onAccountSelect={(id) => {
                setActiveAccountId(id);
                setAccountMenuOpen(false);
              }}
              onChangeMonth={changeMonth}
              onEdit={() => setEditVisible(true)}
              onSelectDate={setSelectedDate}
            />
          )}
          {activeTab === "stories" && (
            <StoryTimeline accounts={accounts} days={currentStoryDays} getCheckIn={getCheckIn} onOpenStory={setSelectedStory} onPublish={() => setPublishVisible(true)} />
          )}
          {activeTab === "profile" && (
            <ProfilePage
              account={activeAccount}
              accounts={accounts}
              stories={currentStoryDays}
              onOpenMahjong={() => setMahjongVisible(true)}
              onOpenCheckIns={() => setActiveTab("stories")}
              consensusHitCount={hitConsensus.length}
              consensusMissCount={missConsensus.length}
              onOpenConsensus={setConsensusVisible}
              onOpenToday={() => {
                const current = new Date();
                setNow(current);
                setYear(current.getFullYear());
                setMonth(current.getMonth());
                setSelectedDate(dateKey(current));
                setActiveTab("calendar");
              }}
            />
          )}
        </View>
        <BottomNav activeTab={activeTab} onChange={setActiveTab} />
        <View style={styles.homeIndicator}><View style={styles.homeIndicatorBar} /></View>
      </SafeAreaView>

      <EditAvailabilityModal
        account={activeAccount}
        dates={dates}
        month={month}
        period={period}
        saveMessage={savedMessage}
        saveOpacity={saveOpacity}
        visible={editVisible}
        year={year}
        onChangeMonth={changeMonth}
        onClose={() => setEditVisible(false)}
        onPeriodChange={setPeriod}
        onSave={saveAvailability}
        onToggleDate={toggleDraftDate}
      />
      <StoryDetailModal
        accounts={accounts}
        checkIn={selectedStory ? getCheckIn(selectedStory) : null}
        storyDate={selectedStory ? storyDateFromDays(selectedStory.id, currentStoryDays) : todayKey}
        story={selectedStory}
        viewerId={activeAccountId}
        canDelete={Boolean(selectedStory && selectedStory.userId === activeAccountId)}
        onClose={() => setSelectedStory(null)}
        onDelete={async () => {
          if (!selectedStory || selectedStory.userId !== activeAccountId) return;
          const storyId = selectedStory.id;
          await deletePublishedStory(storyId);
          await deleteCheckIn(storyId);
          setSelectedStory(null);
        }}
        onSaveStory={async ({ story, date, checkIn }) => {
          if (!selectedStory || selectedStory.userId !== activeAccountId) return;
          await saveCheckIn(selectedStory.id, checkIn);
          await updatePublishedStory(selectedStory.id, { date, story });
          setSelectedStory(null);
        }}
        onSave={async (record) => {
          if (!selectedStory) return;
          await saveCheckIn(selectedStory.id, record);
          setSelectedStory(null);
        }}
      />
      <PublishStoryModal
        account={activeAccount}
        accounts={accounts}
        visible={publishVisible}
        onClose={() => setPublishVisible(false)}
        onPublish={async ({ title, category, location, photoUris, participantIds }) => {
          const id = `story-${Date.now()}-${Math.random().toString(16).slice(2)}`;
          const story: Story = {
            id,
            userId: activeAccount.id,
            userName: activeAccount.short,
            userColor: activeAccount.color,
            time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
            title,
            text: `${category}打卡 · ${location}`,
            mediaCount: photoUris.length,
            type: photoUris.length ? "image" : "text",
            side: currentStoryDays[0]?.stories.length % 2 ? "right" : "left",
            category,
            participantIds
          };
          await saveCheckIn(id, { location, photoUris, ratings: {}, notes: {}, userPhotoUris: {} });
          await publishStory({ date: todayKey, story });
          setPublishVisible(false);
        }}
      />
      <ConsensusListModal
        accounts={accounts}
        items={consensusVisible === "hit" ? hitConsensus : missConsensus}
        kind={consensusVisible}
        onClose={() => setConsensusVisible(null)}
        onOpenStory={(story) => {
          setConsensusVisible(null);
          setSelectedStory(story);
        }}
      />
      <MahjongScoreModal viewerId={activeAccountId} visible={mahjongVisible} onClose={() => setMahjongVisible(false)} />
    </View>
  );
}

function CalendarPage({
  accounts,
  activeAccountId,
  accountMenuOpen,
  availability,
  dates,
  month,
  monthSwipeHandlers,
  selectedDate,
  selectedPeople,
  todayKey,
  year,
  onAccountMenuToggle,
  onAccountSelect,
  onChangeMonth,
  onEdit,
  onSelectDate
}: {
  accounts: Record<AccountId, Account>;
  activeAccountId: AccountId;
  accountMenuOpen: boolean;
  availability: Record<string, AvailabilityPerson[]>;
  dates: CalendarDate[];
  month: number;
  monthSwipeHandlers: GestureResponderHandlers;
  selectedDate: string;
  selectedPeople: AvailabilityPerson[];
  todayKey: string;
  year: number;
  onAccountMenuToggle: () => void;
  onAccountSelect: (id: AccountId) => void;
  onChangeMonth: (offset: number) => void;
  onEdit: () => void;
  onSelectDate: (key: string) => void;
}) {
  const account = accounts[activeAccountId];
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.calendarContent} showsVerticalScrollIndicator={false}>
      <View style={styles.calendarTop}>
        <View style={styles.accountArea}>
          <Pressable accessibilityLabel="切换账户" onPress={onAccountMenuToggle} style={({ pressed }) => [styles.accountAvatar, { backgroundColor: account.color }, pressed && styles.pressed]}>
            <Text style={styles.accountAvatarText}>{account.short}</Text>
            <View style={[styles.accountStatusDot, { backgroundColor: account.color }]} />
          </Pressable>
          {accountMenuOpen && (
            <View style={styles.accountMenu}>
              {(Object.values(accounts) as Account[]).map((item) => (
                <Pressable key={item.id} onPress={() => onAccountSelect(item.id)} style={[styles.accountOption, item.id === activeAccountId && styles.accountOptionActive]}>
                  <View style={[styles.accountOptionDot, { backgroundColor: item.color }]} />
                  <Text style={styles.accountOptionLabel}>{item.label}</Text>
                  <Text style={styles.meta}>{item.id === activeAccountId ? "当前" : "登录"}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        <View style={styles.monthControls}>
          <Pressable accessibilityLabel="上个月" onPress={() => onChangeMonth(-1)} style={styles.monthArrow}>
            <Ionicons name="chevron-back" size={18} color={COLORS.muted} />
          </Pressable>
          <Text style={styles.monthTitle}>{monthLabel(year, month)}</Text>
          <Pressable accessibilityLabel="下个月" onPress={() => onChangeMonth(1)} style={styles.monthArrow}>
            <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
          </Pressable>
        </View>
        <Pressable accessibilityLabel="编辑空闲时间" onPress={onEdit} style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
          <Text style={styles.editButtonText}>编辑</Text>
        </Pressable>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((day) => <Text key={day} style={styles.weekdayText}>{day}</Text>)}
      </View>
      <View style={styles.monthGrid} {...monthSwipeHandlers}>
        {dates.map((date) => {
          const people = availability[date.key] ?? [];
          const selected = date.key === selectedDate;
          const today = date.key === todayKey;
          return (
            <View key={date.key} style={styles.daySlot}>
              <Pressable
                accessibilityLabel={`${date.day}日${people.length ? `，${people.length}人有空` : "，暂无共同空闲"}`}
                onPress={() => onSelectDate(date.key)}
                style={({ pressed }) => [
                  styles.dayCell,
                  people.length > 0 && styles.dayCellAvailable,
                  selected && styles.dayCellSelected,
                  today && styles.dayCellToday,
                  !date.inMonth && styles.dayCellMuted,
                  pressed && styles.dayCellPressed
                ]}
              >
                <View style={[styles.dayNumberBadge, today && styles.todayNumberBadge]}>
                  <Text style={[styles.dayNumber, !date.inMonth && styles.mutedText, today && styles.todayText]}>{date.day}</Text>
                </View>
                <View style={[styles.availabilityStrip, { width: Math.min(48, 18 + people.length * 9) }]}>
                  {people.slice(0, 4).map(({ account: person }) => (
                    <View key={person.id} style={[styles.availabilitySegment, { backgroundColor: person.color }]} />
                  ))}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>

      <View style={styles.insightCard}>
        <SpectrumBand colors={selectedPeople.map(({ account: person }) => person.color)} style={styles.insightSpectrum} />
        <View style={styles.insightCopy}>
          <Text style={styles.insightTitle}>{readableDate(selectedDate)} 共同空闲</Text>
          <Text style={styles.insightText}>
            {selectedPeople.length
              ? selectedPeople.map(({ account: person, day, night }) => `${person.label} ${[day ? "白天" : "", night ? "夜晚" : ""].filter(Boolean).join(" / ")}`).join("，")
              : "这一天还没有好友标记空闲。点右上角编辑即可添加。"}
          </Text>
        </View>
        <View style={styles.insightPeople}>
          {selectedPeople.slice(0, 4).map(({ account: person }, index) => (
            <View key={person.id} style={[styles.personDot, { backgroundColor: person.color, marginLeft: index ? -6 : 0 }]}>
              <Text style={styles.personDotText}>{person.short}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

function StoryTimeline({
  accounts,
  days,
  getCheckIn,
  onOpenStory,
  onPublish
}: {
  accounts: Record<AccountId, Account>;
  days: StoryDay[];
  getCheckIn: (story: Story) => CheckInRecord;
  onOpenStory: (story: Story) => void;
  onPublish: () => void;
}) {
  const circleColors = [...new Set((Object.values(accounts) as Account[]).map((account) => account.color))];
  return (
    <View style={styles.storyPage}>
      <View style={styles.storyHeader}>
        <View style={styles.storyBrand}>
          <View style={styles.colorCluster}>
            {circleColors.map((color, index) => <View key={color} style={[styles.clusterDot, { backgroundColor: color, marginLeft: index ? -8 : 0 }]} />)}
          </View>
          <View>
            <Text style={styles.storyBrandTitle}>小圈</Text>
            <Text style={styles.storyBrandMeta}>{circleColors.length} 位用户正在共享</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="发布打卡" onPress={onPublish} style={({ pressed }) => [styles.addStoryButton, pressed && styles.pressed]}>
          <Ionicons name="add" size={22} color={COLORS.fg} />
        </Pressable>
      </View>
      <ScrollView style={styles.storyScroll} contentContainerStyle={styles.storyScrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.timelineTrunk}>
          {circleColors.map((color) => <View key={color} style={[styles.timelineRail, { backgroundColor: color }]} />)}
        </View>
        {days.map((day) => <TimelineNode key={day.id} day={day} participantColors={circleColors} getCheckIn={getCheckIn} onOpenStory={onOpenStory} />)}
      </ScrollView>
    </View>
  );
}

function TimelineNode({ day, participantColors, getCheckIn, onOpenStory }: { day: StoryDay; participantColors: string[]; getCheckIn: (story: Story) => CheckInRecord; onOpenStory: (story: Story) => void }) {
  const leftStories = day.stories.filter((story) => story.side === "left");
  const rightStories = day.stories.filter((story) => story.side === "right");
  const minHeight = Math.max(180, Math.max(leftStories.length, rightStories.length) * 132 + 34);
  const dayColors = [...new Set([...participantColors, ...day.stories.map((story) => storyColor(story))])];
  return (
    <View style={[styles.timelineNode, { minHeight }]}>
      <View style={styles.timelineLeftColumn}>
        {leftStories.map((story) => <StoryCard key={story.id} story={story} checkIn={getCheckIn(story)} onPress={() => onOpenStory(story)} />)}
      </View>
      <View style={styles.timelineCenter}>
        <View style={[styles.timelineDate, day.label === "今天" && styles.timelineDateCurrent]}>
          <Text style={styles.timelineDateStrong}>{day.label}</Text>
          <Text style={styles.timelineDateSub}>{day.subLabel}</Text>
          <SpectrumBand colors={dayColors} style={styles.dateSpectrum} />
        </View>
      </View>
      <View style={styles.timelineRightColumn}>
        {rightStories.map((story) => <StoryCard key={story.id} story={story} checkIn={getCheckIn(story)} onPress={() => onOpenStory(story)} />)}
      </View>
    </View>
  );
}

function StoryCard({ story, checkIn, onPress }: { story: Story; checkIn: CheckInRecord; onPress: () => void }) {
  const color = storyColor(story);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`查看${story.userName}的${story.title}`} onPress={onPress} style={({ pressed }) => [styles.storyCard, { borderColor: colorWithAlpha(color, 0.34), borderLeftColor: color, backgroundColor: colorWithAlpha(color, 0.075) }, pressed && styles.storyCardPressed]}>
      <View style={styles.storyCardHead}>
        <View style={[styles.storyAvatar, { backgroundColor: color }]}><Text style={styles.storyAvatarText}>{story.userName}</Text></View>
        <Text style={styles.storyTime}>{story.time}</Text>
      </View>
      <View style={styles.storyTitleRow}>
        <Text numberOfLines={2} style={styles.storyCardTitle}>{story.title}</Text>
        <View style={styles.categoryBadge}><Text style={styles.categoryBadgeText}>{storyCategory(story)}</Text></View>
      </View>
      <View style={styles.storyLocationRow}>
        <Ionicons name="location-outline" size={12} color={COLORS.muted} />
        <Text numberOfLines={1} style={styles.storyLocation}>{checkIn.location}</Text>
      </View>
      <View style={styles.storyMediaRow}>
        <Text numberOfLines={1} style={styles.storyMediaLabel}>{compactMediaLabel(story)}</Text>
        <RatingSummary ratings={checkIn.ratings} />
        {story.mediaCount > 0 && (
          <View style={styles.storyThumbs}>
            {Array.from({ length: Math.min(story.mediaCount, 3) }).map((_, index) => <View key={index} style={[styles.storyThumb, { backgroundColor: color }]} />)}
          </View>
        )}
      </View>
    </Pressable>
  );
}

function RatingSummary({ ratings }: { ratings: CheckInRecord["ratings"] }) {
  return (
    <View style={styles.ratingSummary}>
      {CHECK_IN_RATINGS.map((rating) => {
        const voters = (Object.keys(ratings) as AccountId[]).filter((id) => ratings[id] === rating);
        if (!voters.length) return null;
        return (
          <View key={rating} style={styles.ratingBadge}>
            <Text style={styles.ratingBadgeText}>{rating}</Text>
            <View style={styles.ratingVoters}>
              {voters.map((id, index) => <View key={id} style={[styles.ratingVoterDot, { backgroundColor: USER_PALETTE[id], marginLeft: index ? -3 : 0 }]} />)}
            </View>
          </View>
        );
      })}
    </View>
  );
}

type PublishStoryInput = {
  title: string;
  category: StoryCategory;
  location: string;
  photoUris: string[];
  participantIds: AccountId[];
};

function PublishStoryModal({
  account,
  accounts,
  visible,
  onClose,
  onPublish
}: {
  account: Account;
  accounts: Record<AccountId, Account>;
  visible: boolean;
  onClose: () => void;
  onPublish: (input: PublishStoryInput) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<StoryCategory>("美食");
  const [location, setLocation] = useState("");
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [participantIds, setParticipantIds] = useState<AccountId[]>([account.id]);
  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle("");
    setCategory("美食");
    setLocation("");
    setPhotoUris([]);
    setParticipantIds([account.id]);
    setError("");
    setPublishing(false);
  }, [account.id, visible]);

  const pickPhotos = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError("需要相册权限才能添加照片");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, 3 - photoUris.length),
        quality: 0.82
      });
      if (!result.canceled) {
        setPhotoUris((current) => [...current, ...result.assets.map((asset) => asset.uri)].slice(0, 3));
        setError("");
      }
    } catch {
      setError("照片选择失败，请重试");
    }
  };

  const submit = async () => {
    const normalizedTitle = title.trim();
    const normalizedLocation = location.trim();
    if (!normalizedTitle) {
      setError("请填写卡片标题");
      return;
    }
    if (!normalizedLocation) {
      setError("请填写打卡地址");
      return;
    }
    setPublishing(true);
    setError("");
    try {
      await onPublish({ title: normalizedTitle, category, location: normalizedLocation, photoUris, participantIds });
    } catch {
      setPublishing(false);
      setError("发布失败，请重试");
    }
  };

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.storyModalRoot}>
        <Pressable accessibilityLabel="关闭发布打卡" onPress={onClose} style={styles.modalBackdrop} />
        <View style={styles.storyDetailSheet}>
          <View style={styles.sheetHead}>
            <View style={styles.detailUser}>
              <View style={[styles.detailAvatar, { backgroundColor: account.color }]}><Text style={styles.storyAvatarText}>{account.short}</Text></View>
              <View><Text style={styles.sheetTitle}>发布打卡</Text><Text style={styles.meta}>以 {account.label} 的身份发布</Text></View>
            </View>
            <Pressable accessibilityLabel="关闭" onPress={onClose} style={styles.closeButton}><Ionicons name="close" size={22} color={COLORS.fg} /></Pressable>
          </View>
          <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailScrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.checkInField}>
              <Text style={styles.fieldLabel}>卡片标题</Text>
              <View style={styles.textInputFrame}>
                <TextInput
                  accessibilityLabel="卡片标题"
                  value={title}
                  onChangeText={setTitle}
                  placeholder="例如：城南新店打卡"
                  placeholderTextColor={COLORS.muted}
                  maxLength={28}
                  style={styles.textInput}
                />
              </View>
            </View>

            <View style={styles.checkInField}>
              <Text style={styles.fieldLabel}>分类</Text>
              <View style={styles.categoryControl}>
                {STORY_CATEGORIES.map((option) => {
                  const active = category === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityLabel={`选择${option}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => setCategory(option)}
                      style={[styles.categoryOption, active && { borderColor: account.color, backgroundColor: colorWithAlpha(account.color, 0.14) }]}
                    >
                      <Ionicons name={option === "美食" ? "restaurant-outline" : option === "住宿" ? "bed-outline" : "game-controller-outline"} size={16} color={active ? account.color : COLORS.muted} />
                      <Text style={[styles.categoryOptionText, active && { color: account.color }]}>{option}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.checkInField}>
              <Text style={styles.fieldLabel}>本次参与人</Text>
              <View style={styles.participantPicker}>
                {(Object.values(accounts) as Account[]).map((person) => {
                  const active = participantIds.includes(person.id);
                  return (
                    <Pressable
                      key={person.id}
                      accessibilityRole="button"
                      accessibilityLabel={`选择${person.label}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => setParticipantIds((current) => {
                        if (current.includes(person.id)) return current.length === 1 ? current : current.filter((id) => id !== person.id);
                        return [...current, person.id];
                      })}
                      style={[styles.participantChip, active && { borderColor: person.color, backgroundColor: colorWithAlpha(person.color, 0.16) }]}
                    >
                      <View style={[styles.participantDot, { backgroundColor: person.color }]} />
                      <Text style={[styles.participantChipText, active && { color: person.color }]}>{person.short}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.checkInField}>
              <Text style={styles.fieldLabel}>打卡地址</Text>
              <View style={styles.locationInputRow}>
                <Ionicons name="location-outline" size={17} color={COLORS.muted} />
                <TextInput
                  accessibilityLabel="打卡地址"
                  value={location}
                  onChangeText={setLocation}
                  placeholder="填写地点或店名"
                  placeholderTextColor={COLORS.muted}
                  maxLength={48}
                  style={styles.locationInput}
                />
              </View>
            </View>

            <View style={styles.checkInField}>
              <Text style={styles.fieldLabel}>照片（最多 3 张）</Text>
              <View style={styles.detailMediaGrid}>
                {photoUris.map((uri) => <Image key={uri} source={{ uri }} style={styles.detailPhoto} />)}
                {photoUris.length < 3 && (
                  <Pressable accessibilityRole="button" accessibilityLabel="添加照片" onPress={pickPhotos} style={styles.addPhotoButton}>
                    <Ionicons name="add" size={24} color={COLORS.fg} />
                    <Text style={styles.addPhotoText}>照片</Text>
                  </Pressable>
                )}
              </View>
            </View>
            {error ? <Text style={styles.fieldError}>{error}</Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="确认发布" disabled={publishing} onPress={submit} style={[styles.checkInSaveButton, publishing && styles.buttonDisabled]}>
              <Text style={styles.checkInSaveText}>{publishing ? "发布中…" : "发布卡片"}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function MahjongScoreModal({ viewerId, visible, onClose }: { viewerId: AccountId; visible: boolean; onClose: () => void }) {
  const { joined, started, scores, transfers, games, toggleJoined, startGame, recordTransfer, endGame } = useMahjongScore();
  const viewerPlayer = viewerId.toUpperCase() as MahjongPlayerId;
  const [panel, setPanel] = useState<"score" | "transfers" | "games">("score");
  const [to, setTo] = useState<MahjongPlayerId>(() => MAHJONG_PLAYERS.find((item) => item.id !== viewerPlayer)?.id ?? "B");
  const [amountText, setAmountText] = useState("5");
  const [recording, setRecording] = useState(false);
  const [endConfirming, setEndConfirming] = useState(false);
  const amount = Math.min(9999, Math.max(0, Number.parseInt(amountText, 10) || 0));

  useEffect(() => {
    if (!visible) return;
    setPanel("score");
    setRecording(false);
    setEndConfirming(false);
  }, [visible]);

  useEffect(() => {
    if (to === viewerPlayer) setTo(MAHJONG_PLAYERS.find((item) => item.id !== viewerPlayer)?.id ?? "B");
  }, [to, viewerPlayer]);

  const submitTransfer = async () => {
    if (!amount) return;
    setRecording(true);
    try {
      await recordTransfer(viewerPlayer, to, amount);
    } finally {
      setRecording(false);
    }
  };

  const tabs: { id: "score" | "transfers" | "games"; label: string }[] = [
    { id: "score", label: "本局计分" },
    { id: "transfers", label: "给分记录" },
    { id: "games", label: "历史牌局" }
  ];

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.storyModalRoot}>
        <Pressable accessibilityLabel="关闭麻将计分" onPress={onClose} style={styles.modalBackdrop} />
        <View style={styles.storyDetailSheet}>
          <View style={styles.sheetHead}>
            <View>
              <Text style={styles.sheetTitle}>麻将计分</Text>
              <Text style={styles.meta}>{started ? `本局 ${transfers.length} 笔 · ${viewerPlayer} 付款` : `${joined.length}/4 人已加入`}</Text>
            </View>
            <Pressable accessibilityLabel="关闭" onPress={onClose} style={styles.closeButton}><Ionicons name="close" size={22} color={COLORS.fg} /></Pressable>
          </View>

          <View style={styles.mahjongTabs}>
            {tabs.map((tab) => (
              <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: panel === tab.id }} onPress={() => setPanel(tab.id)} style={[styles.mahjongTab, panel === tab.id && styles.mahjongTabActive]}>
                <Text style={[styles.mahjongTabText, panel === tab.id && styles.mahjongTabTextActive]}>{tab.label}</Text>
              </Pressable>
            ))}
          </View>

          <ScrollView style={styles.detailScroll} contentContainerStyle={styles.mahjongContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {panel === "score" && !started && (
              <>
                <View style={styles.mahjongJoinHead}>
                  <Text style={styles.mahjongSectionTitle}>玩家加入</Text>
                  <Text style={styles.meta}>{joined.length}/4</Text>
                </View>
                <View style={styles.mahjongJoinGrid}>
                  {MAHJONG_PLAYERS.map((player) => {
                    const active = joined.includes(player.id);
                    const isSelf = player.id === viewerPlayer;
                    return (
                      <Pressable
                        key={player.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${player.id}${active ? "已加入" : isSelf ? "加入" : "等待加入"}`}
                        accessibilityState={{ selected: active, disabled: !isSelf }}
                        disabled={!isSelf}
                        onPress={() => toggleJoined(player.id)}
                        style={[styles.mahjongJoinPlayer, !isSelf && styles.mahjongJoinPlayerDisabled, active && { borderColor: player.color, backgroundColor: colorWithAlpha(player.color, 0.12) }]}
                      >
                        <View style={[styles.mahjongPlayerAvatar, { backgroundColor: player.color }]}><Text style={styles.mahjongPlayerAvatarText}>{player.id}</Text></View>
                        <Text style={styles.mahjongJoinLabel}>{active ? "已加入" : isSelf ? "点击加入" : "等待本人"}</Text>
                        <Ionicons name={active ? "checkmark-circle" : isSelf ? "add-circle-outline" : "lock-closed-outline"} size={18} color={active ? player.color : COLORS.muted} />
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="开始计分" disabled={joined.length !== 4} onPress={startGame} style={[styles.checkInSaveButton, joined.length !== 4 && styles.buttonDisabled]}>
                  <Text style={styles.checkInSaveText}>{joined.length === 4 ? "开始计分" : `还差 ${4 - joined.length} 人`}</Text>
                </Pressable>
              </>
            )}

            {panel === "score" && started && (
              <>
                <View style={styles.mahjongScoreGrid}>
                  {MAHJONG_PLAYERS.map((player) => {
                    const score = scores[player.id];
                    return (
                      <View key={player.id} style={[styles.mahjongScoreCard, { borderTopColor: player.color }]}>
                        <View style={[styles.mahjongScoreAvatar, { backgroundColor: player.color }]}><Text style={styles.mahjongScoreAvatarText}>{player.id}</Text></View>
                        <Text style={[styles.mahjongScoreValue, score > 0 && styles.mahjongScorePositive, score < 0 && styles.mahjongScoreNegative]}>{score > 0 ? `+${score}` : score}</Text>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.mahjongTransferSection}>
                  <Text style={styles.mahjongSectionTitle}>由 {viewerPlayer} 支付</Text>
                  <Text style={styles.fieldLabel}>支付分数给</Text>
                  <View style={styles.mahjongPlayerControl}>
                    {MAHJONG_PLAYERS.filter((player) => player.id !== viewerPlayer).map((player) => (
                      <Pressable key={player.id} accessibilityRole="button" accessibilityLabel={`支付分数给${player.id}`} accessibilityState={{ selected: to === player.id }} onPress={() => setTo(player.id)} style={[styles.mahjongPlayerOption, to === player.id && { borderColor: player.color, backgroundColor: colorWithAlpha(player.color, 0.14) }]}>
                        <Text style={[styles.mahjongPlayerOptionText, to === player.id && { color: player.color }]}>{player.id}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.fieldLabel}>分值</Text>
                  <View style={styles.mahjongAmountControl}>
                    <Pressable accessibilityRole="button" accessibilityLabel="减少分值" onPress={() => setAmountText(String(Math.max(1, amount - 1)))} style={styles.mahjongAmountButton}><Ionicons name="remove" size={20} color={COLORS.fg} /></Pressable>
                    <View style={styles.mahjongAmountInputFrame}>
                      <TextInput accessibilityLabel="输入分值" keyboardType="number-pad" value={amountText} onChangeText={(value) => setAmountText(value.replace(/\D/g, "").slice(0, 4))} placeholder="分值" placeholderTextColor={COLORS.muted} style={styles.mahjongAmountInput} />
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel="增加分值" onPress={() => setAmountText(String(Math.min(9999, amount + 1)))} style={styles.mahjongAmountButton}><Ionicons name="add" size={20} color={COLORS.fg} /></Pressable>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${viewerPlayer}给${to}${amount}分`} disabled={recording || amount <= 0} onPress={submitTransfer} style={[styles.checkInSaveButton, (recording || amount <= 0) && styles.buttonDisabled]}>
                    <Text style={styles.checkInSaveText}>{recording ? "记录中…" : `${viewerPlayer} 给 ${to} ${amount} 分`}</Text>
                  </Pressable>
                </View>

                <View style={styles.mahjongEndSection}>
                  <View><Text style={styles.mahjongSectionTitle}>结束游戏</Text><Text style={styles.meta}>保存四人最终分数到历史牌局</Text></View>
                  {endConfirming ? (
                    <View style={styles.deleteConfirmActions}>
                      <Pressable accessibilityRole="button" accessibilityLabel="取消结束游戏" onPress={() => setEndConfirming(false)} style={styles.deleteCancelButton}><Text style={styles.deleteCancelText}>取消</Text></Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel="确认结束并保存" onPress={async () => { await endGame(); setEndConfirming(false); setPanel("games"); }} style={styles.mahjongEndConfirmButton}><Text style={styles.mahjongEndConfirmText}>确认保存</Text></Pressable>
                    </View>
                  ) : (
                    <Pressable accessibilityRole="button" accessibilityLabel="结束并保存本局" onPress={() => setEndConfirming(true)} style={styles.mahjongEndButton}><Ionicons name="flag-outline" size={17} color={COLORS.fg} /><Text style={styles.mahjongEndButtonText}>结束并保存本局</Text></Pressable>
                  )}
                </View>
              </>
            )}

            {panel === "transfers" && (
              <View style={styles.mahjongHistory}>
                <Text style={styles.mahjongSectionTitle}>本局给分记录</Text>
                {transfers.length ? transfers.map((transfer) => (
                  <View key={transfer.id} style={styles.mahjongHistoryRow}>
                    <View style={styles.mahjongHistoryPlayers}>
                      <View style={[styles.mahjongHistoryDot, { backgroundColor: MAHJONG_PLAYERS.find((item) => item.id === transfer.from)?.color }]} />
                      <Text style={styles.mahjongHistoryText}>{transfer.from} 给 {transfer.to}</Text>
                    </View>
                    <Text style={styles.mahjongHistoryAmount}>{transfer.amount} 分</Text>
                  </View>
                )) : <Text style={styles.mahjongEmptyText}>暂无给分记录</Text>}
              </View>
            )}

            {panel === "games" && (
              <View style={styles.mahjongGameHistory}>
                {games.length ? games.map((game) => (
                  <View key={game.id} style={styles.mahjongGameCard}>
                    <Text style={styles.mahjongGameDate}>{new Date(game.endedAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</Text>
                    <View style={styles.mahjongGameScores}>
                      {MAHJONG_PLAYERS.map((player) => {
                        const score = game.scores[player.id];
                        return <View key={player.id} style={styles.mahjongGameScore}><View style={[styles.mahjongHistoryDot, { backgroundColor: player.color }]} /><Text style={styles.mahjongGameScoreText}>{player.id} {score > 0 ? `+${score}` : score}</Text></View>;
                      })}
                    </View>
                  </View>
                )) : <Text style={styles.mahjongEmptyText}>暂无历史牌局</Text>}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function ProfilePage({
  account,
  accounts,
  stories,
  onOpenMahjong,
  onOpenCheckIns,
  consensusHitCount,
  consensusMissCount,
  onOpenConsensus,
  onOpenToday
}: {
  account: Account;
  accounts: Record<AccountId, Account>;
  stories: StoryDay[];
  onOpenMahjong: () => void;
  onOpenCheckIns: () => void;
  consensusHitCount: number;
  consensusMissCount: number;
  onOpenConsensus: (kind: ConsensusKind) => void;
  onOpenToday: () => void;
}) {
  const storyCount = stories.flatMap((day) => day.stories).filter((story) => story.userId === account.id).length;
  const people = Object.values(accounts) as Account[];
  const [selectedColorId, setSelectedColorId] = useState<AccountId>(account.id);
  const selectedColorAccount = accounts[selectedColorId] ?? account;
  const utilityItems: { label: string; icon: keyof typeof Ionicons.glyphMap; count?: number; onPress: () => void }[] = [
    { label: "麻将计分", icon: "grid-outline", onPress: onOpenMahjong },
    { label: "查看打卡", icon: "map-outline", onPress: onOpenCheckIns },
    { label: "一致为夯", icon: "flame-outline", count: consensusHitCount, onPress: () => onOpenConsensus("hit") },
    { label: "一致为拉", icon: "thumbs-down-outline", count: consensusMissCount, onPress: () => onOpenConsensus("miss") },
    { label: "回到今天", icon: "calendar-clear-outline", onPress: onOpenToday }
  ];

  useEffect(() => {
    setSelectedColorId(account.id);
  }, [account.id]);

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.profileContent} showsVerticalScrollIndicator={false}>
      <View style={styles.profileHero}>
        <View style={styles.profileHead}>
          <View style={[styles.profileAvatar, { backgroundColor: account.color }]}><Text style={styles.profileAvatarText}>{account.short}</Text></View>
          <View>
            <Text style={styles.profileName}>{account.label}</Text>
            <Text style={styles.meta}>只对好友可见 · {Math.max(0, people.length - 1)} 位朋友</Text>
          </View>
        </View>
        <View style={styles.profileStats}>
          <ProfileStat value={account.day.length} label="白天空闲" />
          <ProfileStat value={account.night.length} label="夜晚空闲" />
          <ProfileStat value={storyCount} label="打卡记录" />
        </View>
      </View>

      <View style={styles.utilitySection}>
        <Text style={styles.utilityTitle}>小功能</Text>
        <View style={styles.utilityGrid}>
          {utilityItems.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={item.onPress}
              style={({ pressed }) => [styles.utilityButton, pressed && styles.pressed]}
            >
              <View style={styles.utilityIcon}><Ionicons name={item.icon} size={19} color={COLORS.fg} /></View>
              <Text style={styles.utilityLabel}>{item.label}</Text>
              {typeof item.count === "number" && <Text style={styles.utilityCount}>{item.count} 张</Text>}
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.friendColorSection}>
        <View style={styles.friendColorHead}>
          <Text style={styles.friendColorTitle}>好友颜色</Text>
          <View style={styles.friendColorIdentity}>
            <View style={[styles.friendColorDot, { backgroundColor: selectedColorAccount.color }]} />
            <Text style={styles.friendColorName}>{selectedColorAccount.label}</Text>
            {selectedColorAccount.id === account.id && <Text style={styles.friendColorRole}>我</Text>}
          </View>
        </View>
        <View style={styles.friendColorBar}>
          {people.map((item) => {
            const selected = item.id === selectedColorId;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`查看${item.label}的颜色`}
                accessibilityState={{ selected }}
                onHoverIn={() => setSelectedColorId(item.id)}
                onPress={() => setSelectedColorId(item.id)}
                style={[styles.friendColorSegment, { backgroundColor: item.color }, selected && styles.friendColorSegmentSelected]}
              />
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

function ProfileStat({ value, label }: { value: number; label: string }) {
  return <View style={styles.profileStat}><Text style={styles.profileStatValue}>{value}</Text><Text style={styles.profileStatLabel}>{label}</Text></View>;
}

function ConsensusListModal({
  accounts,
  items,
  kind,
  onClose,
  onOpenStory
}: {
  accounts: Record<AccountId, Account>;
  items: { day: StoryDay; story: Story; checkIn: CheckInRecord }[];
  kind: ConsensusKind | null;
  onClose: () => void;
  onOpenStory: (story: Story) => void;
}) {
  const rating: CheckInRating = kind === "miss" ? "拉" : "夯";
  const title = kind === "miss" ? "一致为拉" : "一致为夯";
  return (
    <Modal animationType="fade" transparent visible={Boolean(kind)} onRequestClose={onClose}>
      <View style={styles.storyModalRoot}>
        <Pressable accessibilityLabel="关闭一致评价清单" onPress={onClose} style={styles.modalBackdrop} />
        <View style={styles.storyDetailSheet}>
          <View style={styles.sheetHead}>
            <View>
              <Text style={styles.sheetTitle}>{title}</Text>
              <Text style={styles.meta}>{items.length} 张卡片 · 当前小圈 {Object.keys(accounts).length} 人</Text>
            </View>
            <Pressable accessibilityLabel="关闭" onPress={onClose} style={styles.closeButton}><Ionicons name="close" size={22} color={COLORS.fg} /></Pressable>
          </View>
          <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailScrollContent} showsVerticalScrollIndicator={false}>
            {items.length ? items.map(({ day, story, checkIn }) => {
              const color = storyColor(story);
              return (
                <Pressable key={story.id} accessibilityRole="button" accessibilityLabel={`打开${story.title}`} onPress={() => onOpenStory(story)} style={({ pressed }) => [styles.consensusCard, { borderLeftColor: color }, pressed && styles.pressed]}>
                  <View style={styles.consensusCardHead}>
                    <Text numberOfLines={2} style={styles.consensusTitle}>{story.title}</Text>
                    <View style={[styles.consensusBadge, { borderColor: colorWithAlpha(color, 0.5), backgroundColor: colorWithAlpha(color, 0.12) }]}><Text style={[styles.consensusBadgeText, { color }]}>{rating}</Text></View>
                  </View>
                  <Text style={styles.meta}>{day.id} · {checkIn.location}</Text>
                  <View style={styles.detailMediaGrid}>
                    {checkIn.photoUris.length ? checkIn.photoUris.slice(0, 2).map((uri) => <Image key={uri} source={{ uri }} style={styles.memberRecordPhoto} />) : <View style={[styles.memberRecordPhoto, { backgroundColor: colorWithAlpha(color, 0.36) }]}><Ionicons name="image-outline" size={18} color={COLORS.fg} /></View>}
                  </View>
                </Pressable>
              );
            }) : (
              <View style={styles.emptyConsensus}>
                <Ionicons name="albums-outline" size={30} color={COLORS.muted} />
                <Text style={styles.emptyConsensusText}>还没有符合条件的卡片</Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function BottomNav({ activeTab, onChange }: { activeTab: AppTab; onChange: (tab: AppTab) => void }) {
  const tabs: { id: AppTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: "calendar", label: "日历", icon: "calendar-outline" },
    { id: "stories", label: "故事线", icon: "git-branch-outline" },
    { id: "profile", label: "个人", icon: "person-outline" }
  ];
  return (
    <View style={styles.tabBar}>
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onChange(tab.id)} style={({ pressed }) => [styles.tabButton, active && styles.tabButtonActive, pressed && styles.pressed]}>
            <Ionicons name={tab.icon} size={22} color={active ? COLORS.fg : COLORS.muted} />
            {active && <SpectrumBand colors={Object.values(USER_PALETTE)} style={styles.tabSpectrum} />}
            <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function EditAvailabilityModal({
  account,
  dates,
  month,
  period,
  saveMessage,
  saveOpacity,
  visible,
  year,
  onChangeMonth,
  onClose,
  onPeriodChange,
  onSave,
  onToggleDate
}: {
  account: Account;
  dates: CalendarDate[];
  month: number;
  period: DayPeriod;
  saveMessage: string;
  saveOpacity: Animated.Value;
  visible: boolean;
  year: number;
  onChangeMonth: (offset: number) => void;
  onClose: () => void;
  onPeriodChange: (period: DayPeriod) => void;
  onSave: () => void;
  onToggleDate: (key: string) => void;
}) {
  const selected = account[period];
  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable accessibilityLabel="关闭编辑" onPress={onClose} style={styles.modalBackdrop} />
        <View style={styles.editSheet}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>选择空闲日期</Text>
            <Pressable accessibilityLabel="关闭" onPress={onClose} style={styles.closeButton}><Ionicons name="close" size={22} color={COLORS.fg} /></Pressable>
          </View>
          <View style={styles.periodControl}>
            {(["day", "night"] as DayPeriod[]).map((value) => (
              <Pressable key={value} onPress={() => onPeriodChange(value)} style={[styles.periodButton, period === value && styles.periodButtonActive]}>
                <Text style={[styles.periodButtonText, period === value && styles.periodButtonTextActive]}>{value === "day" ? "白天" : "夜晚"}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.pickMonthBar}>
            <Pressable accessibilityLabel="上个月" onPress={() => onChangeMonth(-1)} style={styles.miniIcon}><Ionicons name="chevron-back" size={18} color={COLORS.fg} /></Pressable>
            <Text style={styles.pickMonthTitle}>{monthLabel(year, month)}</Text>
            <Pressable accessibilityLabel="下个月" onPress={() => onChangeMonth(1)} style={styles.miniIcon}><Ionicons name="chevron-forward" size={18} color={COLORS.fg} /></Pressable>
          </View>
          <View style={styles.pickWeekdays}>{WEEKDAYS.map((day) => <Text key={day} style={styles.pickWeekday}>{day}</Text>)}</View>
          <View style={styles.pickGrid}>
            {dates.map((date) => {
              const active = selected.includes(date.key);
              return (
                <View key={date.key} style={styles.pickSlot}>
                  <Pressable disabled={!date.inMonth} onPress={() => onToggleDate(date.key)} style={({ pressed }) => [styles.pickDay, active && styles.pickDayActive, active && period === "night" && styles.pickDayNight, !date.inMonth && styles.pickDayMuted, pressed && styles.pressed]}>
                    <Text style={[styles.pickDayText, active && styles.pickDayTextActive]}>{date.day}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Text style={styles.sheetHint}>{selected.length ? `${account.label} 已选择${period === "day" ? "白天" : "夜晚"} ${selected.length} 天。` : `${account.label} 当前无空闲，保存后会清空这一段。`}</Text>
          <Pressable
            accessibilityLabel="保存空闲日期"
            accessibilityRole="button"
            onPress={onSave}
            style={({ pressed }) => [styles.saveButton, pressed && styles.pressed]}
          >
            <Text style={styles.saveButtonText}>{selected.length ? `保存${period === "day" ? "白天" : "夜晚"} ${selected.length} 天` : `保存${period === "day" ? "白天" : "夜晚"}无空闲`}</Text>
          </Pressable>
          <Animated.View pointerEvents="none" style={[styles.savedMessage, { opacity: saveOpacity }]}>
            <Text style={styles.savedMessageText}>{saveMessage}</Text>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

function StoryDetailModal({
  accounts,
  story,
  storyDate,
  checkIn,
  viewerId,
  canDelete,
  onClose,
  onDelete,
  onSaveStory,
  onSave
}: {
  accounts: Record<AccountId, Account>;
  story: Story | null;
  storyDate: string;
  checkIn: CheckInRecord | null;
  viewerId: AccountId;
  canDelete: boolean;
  onClose: () => void;
  onDelete: () => Promise<void>;
  onSaveStory: (input: { story: Story; date: string; checkIn: CheckInRecord }) => Promise<void>;
  onSave: (record: CheckInRecord) => Promise<void>;
}) {
  const color = story ? storyColor(story) : COLORS.fg;
  const viewerColor = USER_PALETTE[viewerId];
  const isOwner = story?.userId === viewerId;
  const [draft, setDraft] = useState<CheckInRecord | null>(null);
  const [cardTitle, setCardTitle] = useState("");
  const [cardDate, setCardDate] = useState(storyDate);
  const [cardCategory, setCardCategory] = useState<StoryCategory>("美食");
  const [participantIds, setParticipantIds] = useState<AccountId[]>([]);
  const [myText, setMyText] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [deleteConfirming, setDeleteConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setDraft(checkIn ? {
      ...checkIn,
      ratings: { ...checkIn.ratings },
      photoUris: [...checkIn.photoUris],
      notes: { ...(checkIn.notes ?? {}) },
      userPhotoUris: { ...(checkIn.userPhotoUris ?? {}) }
    } : null);
    setCardTitle(story?.title ?? "");
    setCardDate(storyDate);
    setCardCategory(story ? storyCategory(story) : "美食");
    setParticipantIds(story?.participantIds?.length ? story.participantIds : story ? [story.userId] : []);
    setMyText(checkIn?.notes?.[viewerId] ?? "");
    setPhotoError("");
    setDeleteConfirming(false);
    setDeleting(false);
  }, [story?.id, storyDate, viewerId, checkIn?.location, JSON.stringify(checkIn?.ratings), JSON.stringify(checkIn?.notes), JSON.stringify(checkIn?.userPhotoUris), checkIn?.photoUris.join("|")]);

  const pickPhotos = async () => {
    if (!draft) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPhotoError("需要相册权限才能添加照片");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, 3 - draft.photoUris.length),
        quality: 0.82
      });
      if (!result.canceled) {
        setDraft((current) => current ? {
          ...current,
          photoUris: [...current.photoUris, ...result.assets.map((asset) => asset.uri)].slice(0, 3)
        } : current);
        setPhotoError("");
      }
    } catch {
      setPhotoError("照片选择失败，请重试");
    }
  };

  const pickMyPhotos = async () => {
    if (!draft) return;
    const currentPhotos = draft.userPhotoUris?.[viewerId] ?? [];
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPhotoError("需要相册权限才能添加照片");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, 3 - currentPhotos.length),
        quality: 0.82
      });
      if (!result.canceled) {
        setDraft((current) => current ? {
          ...current,
          userPhotoUris: {
            ...(current.userPhotoUris ?? {}),
            [viewerId]: [...currentPhotos, ...result.assets.map((asset) => asset.uri)].slice(0, 3)
          }
        } : current);
        setPhotoError("");
      }
    } catch {
      setPhotoError("照片选择失败，请重试");
    }
  };

  const saveMyRecord = async () => {
    if (!draft) return;
    await onSave({
      ...draft,
      notes: { ...(draft.notes ?? {}), [viewerId]: myText.trim() }
    });
  };

  const deleteMyRecord = async () => {
    if (!draft) return;
    const nextRatings = { ...draft.ratings };
    const nextNotes = { ...(draft.notes ?? {}) };
    const nextPhotos = { ...(draft.userPhotoUris ?? {}) };
    delete nextRatings[viewerId];
    delete nextNotes[viewerId];
    delete nextPhotos[viewerId];
    await onSave({ ...draft, ratings: nextRatings, notes: nextNotes, userPhotoUris: nextPhotos });
  };

  const saveCard = async () => {
    if (!story || !draft || !isOwner) return;
    await onSaveStory({
      date: cardDate,
      checkIn: draft,
      story: {
        ...story,
        title: cardTitle.trim() || story.title,
        category: cardCategory,
        text: `${cardCategory}打卡 · ${draft.location}`,
        mediaCount: draft.photoUris.length,
        type: draft.photoUris.length ? "image" : "text",
        participantIds
      }
    });
  };

  return (
    <Modal animationType="fade" transparent visible={Boolean(story)} onRequestClose={onClose}>
      <View style={styles.storyModalRoot}>
        <Pressable accessibilityLabel="关闭故事详情" onPress={onClose} style={styles.modalBackdrop} />
        {story && draft && (
          <View style={styles.storyDetailSheet}>
            <View style={styles.sheetHead}>
              <View style={styles.detailUser}>
                <View style={[styles.detailAvatar, { backgroundColor: color }]}><Text style={styles.storyAvatarText}>{story.userName}</Text></View>
                <View><Text style={styles.detailUserName}>{story.userName}</Text><Text style={styles.meta}>{story.time} · {mediaLabel(story)}</Text></View>
              </View>
              <Pressable accessibilityLabel="关闭" onPress={onClose} style={styles.closeButton}><Ionicons name="close" size={22} color={COLORS.fg} /></Pressable>
            </View>
            <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailScrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {isOwner ? (
                <View style={styles.checkInField}>
                  <Text style={styles.fieldLabel}>卡片标题</Text>
                  <View style={styles.textInputFrame}>
                    <TextInput
                      accessibilityLabel="编辑卡片标题"
                      value={cardTitle}
                      onChangeText={setCardTitle}
                      maxLength={28}
                      style={styles.textInput}
                    />
                  </View>
                </View>
              ) : (
                <Text style={styles.detailTitle}>{story.title}</Text>
              )}
              <View style={styles.detailMetaGrid}>
                <View style={styles.detailMetaItem}>
                  <Text style={styles.detailMetaLabel}>日期</Text>
                  {isOwner ? (
                    <TextInput accessibilityLabel="编辑日期" value={cardDate} onChangeText={setCardDate} style={styles.detailMetaInput} />
                  ) : (
                    <Text style={styles.detailMetaValue}>{cardDate}</Text>
                  )}
                </View>
                <View style={styles.detailMetaItem}>
                  <Text style={styles.detailMetaLabel}>分类</Text>
                  {isOwner ? (
                    <View style={styles.inlineCategoryControl}>
                      {STORY_CATEGORIES.map((option) => (
                        <Pressable key={option} accessibilityRole="button" accessibilityLabel={`选择${option}`} onPress={() => setCardCategory(option)} style={[styles.inlineCategoryOption, cardCategory === option && { borderColor: color, backgroundColor: colorWithAlpha(color, 0.16) }]}>
                          <Text style={[styles.inlineCategoryText, cardCategory === option && { color }]}>{option}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.detailMetaValue}>{cardCategory}</Text>
                  )}
                </View>
              </View>
              <View style={styles.checkInField}>
                <Text style={styles.fieldLabel}>本次参与人</Text>
                <View style={styles.participantPicker}>
                  {(Object.values(accounts) as Account[]).map((person) => {
                    const active = participantIds.includes(person.id);
                    if (!isOwner && !active) return null;
                    return (
                      <Pressable
                        key={person.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${person.label}${active ? "已参与" : "未参与"}`}
                        disabled={!isOwner}
                        onPress={() => setParticipantIds((current) => {
                          if (current.includes(person.id)) return current.length === 1 ? current : current.filter((id) => id !== person.id);
                          return [...current, person.id];
                        })}
                        style={[styles.participantChip, active && { borderColor: person.color, backgroundColor: colorWithAlpha(person.color, 0.16) }, !isOwner && styles.participantChipReadonly]}
                      >
                        <View style={[styles.participantDot, { backgroundColor: person.color }]} />
                        <Text style={[styles.participantChipText, active && { color: person.color }]}>{person.short}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={styles.detailMediaGrid}>
                {draft.photoUris.map((uri) => (
                  <Image key={uri} source={{ uri }} style={styles.detailPhoto} />
                ))}
                {!draft.photoUris.length && Array.from({ length: Math.min(story.mediaCount, 2) }).map((_, index) => (
                  <View key={index} style={[styles.detailMedia, { backgroundColor: colorWithAlpha(color, 0.72) }]}><Ionicons name="image-outline" size={24} color="rgba(247,248,250,0.8)" /></View>
                ))}
                {isOwner && draft.photoUris.length < 3 && (
                  <Pressable accessibilityRole="button" accessibilityLabel="添加照片" onPress={pickPhotos} style={styles.addPhotoButton}>
                    <Ionicons name="add" size={24} color={COLORS.fg} />
                    <Text style={styles.addPhotoText}>照片</Text>
                  </Pressable>
                )}
              </View>
              {photoError ? <Text style={styles.fieldError}>{photoError}</Text> : null}

              <View style={styles.checkInField}>
                <Text style={styles.fieldLabel}>打卡地点</Text>
                <View style={styles.locationInputRow}>
                  <Ionicons name="location-outline" size={17} color={COLORS.muted} />
                  <TextInput
                    accessibilityLabel="打卡地址"
                    value={draft.location}
                    onChangeText={(location) => setDraft((current) => current ? { ...current, location } : current)}
                    editable={isOwner}
                    placeholder="填写打卡地址"
                    placeholderTextColor={COLORS.muted}
                    style={[styles.locationInput, !isOwner && styles.locationInputDisabled]}
                  />
                </View>
              </View>

              <View style={styles.checkInField}>
                <Text style={styles.fieldLabel}>{hasUserRecord(draft, viewerId) ? "编辑我的记录" : "增加我的记录"}</Text>
                <View style={styles.ratingControl}>
                  {CHECK_IN_RATINGS.map((rating) => {
                    const active = draft.ratings[viewerId] === rating;
                    return (
                      <Pressable
                        key={rating}
                        accessibilityRole="button"
                        accessibilityLabel={`我的评价为${rating}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => setDraft((current) => current ? { ...current, ratings: { ...current.ratings, [viewerId]: rating } } : current)}
                        style={[styles.ratingOption, active && { borderColor: viewerColor, backgroundColor: colorWithAlpha(viewerColor, 0.14) }]}
                      >
                        <Text style={[styles.ratingOptionText, active && { color: viewerColor }]}>{rating}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={styles.textInputFrame}>
                <TextInput
                  accessibilityLabel="我的文字记录"
                  value={myText}
                  onChangeText={setMyText}
                  placeholder="写下我的感受"
                  placeholderTextColor={COLORS.muted}
                  multiline
                  maxLength={120}
                  style={[styles.textInput, styles.recordTextInput]}
                />
              </View>
              <View style={styles.detailMediaGrid}>
                {(draft.userPhotoUris?.[viewerId] ?? []).map((uri) => <Image key={uri} source={{ uri }} style={styles.detailPhoto} />)}
                {(draft.userPhotoUris?.[viewerId] ?? []).length < 3 && (
                  <Pressable accessibilityRole="button" accessibilityLabel="添加我的照片" onPress={pickMyPhotos} style={styles.addPhotoButton}>
                    <Ionicons name="add" size={24} color={COLORS.fg} />
                    <Text style={styles.addPhotoText}>我的照片</Text>
                  </Pressable>
                )}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="保存我的记录" onPress={saveMyRecord} style={styles.checkInSaveButton}>
                <Text style={styles.checkInSaveText}>保存我的记录</Text>
              </Pressable>
              {hasUserRecord(draft, viewerId) && (
                <Pressable accessibilityRole="button" accessibilityLabel="删除我的记录" onPress={deleteMyRecord} style={styles.secondaryDangerButton}>
                  <Text style={styles.secondaryDangerText}>删除我的记录</Text>
                </Pressable>
              )}
              <View style={styles.memberRecordList}>
                <Text style={styles.fieldLabel}>全部记录</Text>
                {(Object.values(accounts) as Account[]).map((person) => {
                  const rating = draft.ratings[person.id];
                  const note = draft.notes?.[person.id];
                  const photos = draft.userPhotoUris?.[person.id] ?? [];
                  const empty = !rating && !note && !photos.length;
                  return (
                    <View key={person.id} style={styles.memberRecordCard}>
                      <View style={styles.memberRecordHead}>
                        <View style={[styles.memberRecordAvatar, { backgroundColor: person.color }]}><Text style={styles.storyAvatarText}>{person.short}</Text></View>
                        <Text style={styles.memberRecordName}>{person.label}</Text>
                        <Text style={[styles.memberRecordRating, rating && { color: person.color }]}>{rating ?? "未评价"}</Text>
                      </View>
                      {empty ? <Text style={styles.memberRecordEmpty}>还没有记录</Text> : null}
                      {note ? <Text style={styles.memberRecordText}>{note}</Text> : null}
                      {photos.length ? (
                        <View style={styles.memberRecordPhotos}>{photos.map((uri) => <Image key={uri} source={{ uri }} style={styles.memberRecordPhoto} />)}</View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
              {isOwner && (
                <Pressable accessibilityRole="button" accessibilityLabel="保存卡片资料" onPress={saveCard} style={styles.ownerSaveButton}>
                  <Text style={styles.ownerSaveText}>保存卡片资料</Text>
                </Pressable>
              )}
              {isOwner && canDelete && (
                deleteConfirming ? (
                  <View style={styles.deleteConfirmPanel}>
                    <Text style={styles.deleteConfirmText}>删除后无法恢复，确定删除这张卡片？</Text>
                    <View style={styles.deleteConfirmActions}>
                      <Pressable accessibilityRole="button" accessibilityLabel="取消删除" disabled={deleting} onPress={() => setDeleteConfirming(false)} style={styles.deleteCancelButton}>
                        <Text style={styles.deleteCancelText}>取消</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="确认删除卡片"
                        disabled={deleting}
                        onPress={async () => {
                          setDeleting(true);
                          try {
                            await onDelete();
                          } catch {
                            setDeleting(false);
                            setPhotoError("删除失败，请重试");
                          }
                        }}
                        style={[styles.deleteConfirmButton, deleting && styles.buttonDisabled]}
                      >
                        <Text style={styles.deleteConfirmButtonText}>{deleting ? "删除中…" : "确认删除"}</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="删除卡片" onPress={() => setDeleteConfirming(true)} style={styles.deleteStoryButton}>
                    <Ionicons name="trash-outline" size={17} color={COLORS.danger} />
                    <Text style={styles.deleteStoryText}>删除卡片</Text>
                  </Pressable>
                )
              )}
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: COLORS.bg, alignItems: "center" },
  appFrame: {
    flex: 1,
    width: "100%",
    maxWidth: 430,
    backgroundColor: COLORS.bg,
    ...(Platform.OS === "web" ? { borderLeftWidth: 1, borderRightWidth: 1, borderColor: COLORS.subtleBorder } : {})
  },
  content: { flex: 1, minHeight: 0 },
  page: { flex: 1 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
  spectrumBand: { width: "100%", height: 5, borderRadius: 3, flexDirection: "row", overflow: "hidden", backgroundColor: COLORS.subtleBorder },
  spectrumSegment: { flex: 1, height: "100%" },
  mutedText: { color: COLORS.muted },
  meta: { color: COLORS.muted, fontSize: 12, lineHeight: 17 },
  calendarContent: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, gap: 8 },
  calendarTop: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", zIndex: 5 },
  accountArea: { width: 48, alignItems: "flex-start", zIndex: 8 },
  accountAvatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: COLORS.bg, alignItems: "center", justifyContent: "center" },
  accountAvatarText: { color: COLORS.fg, fontSize: 13, fontWeight: "800" },
  accountStatusDot: { position: "absolute", right: 1, bottom: 1, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: COLORS.surface },
  accountMenu: { position: "absolute", top: 50, left: 0, width: 190, padding: 8, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, backgroundColor: COLORS.surfaceRaised, gap: 4, zIndex: 20, elevation: 20, shadowColor: "#000", shadowOpacity: 0.36, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
  accountOption: { minHeight: 42, borderRadius: 12, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 9 },
  accountOptionActive: { backgroundColor: COLORS.accentSoft },
  accountOptionDot: { width: 14, height: 14, borderRadius: 7 },
  accountOptionLabel: { flex: 1, color: COLORS.fg, fontSize: 13, fontWeight: "600" },
  monthControls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2 },
  monthArrow: { width: 28, height: 36, alignItems: "center", justifyContent: "center" },
  monthTitle: { minWidth: 76, color: COLORS.fg, fontSize: 17, lineHeight: 22, fontWeight: "800", textAlign: "center", fontVariant: ["tabular-nums"] },
  editButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center" },
  editButtonText: { color: COLORS.fg, fontSize: 12, fontWeight: "800" },
  weekdayRow: { flexDirection: "row", paddingTop: 2 },
  weekdayText: { width: `${100 / 7}%`, color: COLORS.muted, fontSize: 10, textAlign: "center", lineHeight: 20 },
  monthGrid: { flexDirection: "row", flexWrap: "wrap", minHeight: 360 },
  daySlot: { width: `${100 / 7}%`, padding: 2 },
  dayCell: { height: 67, borderWidth: 1, borderColor: COLORS.subtleBorder, borderRadius: 10, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "space-between", paddingVertical: 9, overflow: "hidden" },
  dayCellAvailable: { backgroundColor: COLORS.surfaceRaised },
  dayCellSelected: { borderColor: COLORS.fg, backgroundColor: "rgba(247,248,250,0.08)" },
  dayCellToday: { borderColor: COLORS.fg, borderWidth: 1.5, backgroundColor: "rgba(247,248,250,0.08)" },
  dayCellMuted: { opacity: 0.36 },
  dayCellPressed: { transform: [{ scale: 0.95 }] },
  dayNumberBadge: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  todayNumberBadge: { backgroundColor: COLORS.fg },
  dayNumber: { color: COLORS.fg, fontSize: 16, lineHeight: 20, fontWeight: "800", fontVariant: ["tabular-nums"] },
  todayText: { color: COLORS.bg },
  availabilityStrip: { height: 7, borderRadius: 4, flexDirection: "row", overflow: "hidden", backgroundColor: COLORS.subtleBorder },
  availabilitySegment: { flex: 1, height: 7 },
  insightCard: { minHeight: 104, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.surface, padding: 12, flexDirection: "row", flexWrap: "wrap", gap: 10, overflow: "hidden" },
  insightSpectrum: { height: 6, marginBottom: 2 },
  insightCopy: { flex: 1, minWidth: 210 },
  insightTitle: { color: COLORS.fg, fontSize: 14, lineHeight: 19, fontWeight: "800", marginBottom: 4 },
  insightText: { color: COLORS.muted, fontSize: 12, lineHeight: 17 },
  insightPeople: { minWidth: 58, flexDirection: "row", justifyContent: "flex-end", alignItems: "flex-start" },
  personDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: COLORS.surface, alignItems: "center", justifyContent: "center" },
  personDotText: { color: COLORS.fg, fontSize: 11, fontWeight: "900" },
  storyPage: { flex: 1, backgroundColor: COLORS.bg },
  storyHeader: { minHeight: 72, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  storyBrand: { flexDirection: "row", alignItems: "center", gap: 11 },
  storyBrandTitle: { color: COLORS.fg, fontSize: 17, lineHeight: 21, fontWeight: "900" },
  storyBrandMeta: { color: COLORS.muted, fontSize: 10, lineHeight: 14 },
  colorCluster: { minWidth: 58, height: 34, flexDirection: "row", alignItems: "center" },
  clusterDot: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: COLORS.bg },
  addStoryButton: { width: 44, height: 44, borderWidth: 1, borderColor: COLORS.border, borderRadius: 22, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center" },
  storyScroll: { flex: 1 },
  storyScrollContent: { position: "relative", paddingHorizontal: 18, paddingTop: 8, paddingBottom: 70 },
  timelineTrunk: { position: "absolute", top: 8, bottom: 20, left: "50%", width: 6, marginLeft: -3, flexDirection: "row", borderRadius: 3, overflow: "hidden", opacity: 0.72 },
  timelineRail: { flex: 1, height: "100%" },
  timelineNode: { width: "100%", flexDirection: "row", marginBottom: 8 },
  timelineLeftColumn: { flex: 1, paddingRight: 16, gap: 10, paddingTop: 2 },
  timelineCenter: { width: 58, alignItems: "center" },
  timelineRightColumn: { flex: 1, paddingLeft: 16, gap: 10, paddingTop: 42 },
  timelineDate: { width: 58, height: 58, borderRadius: 29, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceRaised, alignItems: "center", justifyContent: "center", zIndex: 2, overflow: "hidden" },
  timelineDateCurrent: { borderColor: COLORS.fg, backgroundColor: COLORS.surfaceRaised },
  dateSpectrum: { position: "absolute", left: 11, right: 11, bottom: 6, width: 36, height: 4 },
  timelineDateStrong: { color: COLORS.fg, fontSize: 13, lineHeight: 16, fontWeight: "800" },
  timelineDateSub: { color: COLORS.muted, fontSize: 10, lineHeight: 13 },
  storyCard: { width: "100%", minHeight: 116, borderWidth: 1, borderLeftWidth: 3, borderRadius: 8, padding: 10 },
  storyCardPressed: { transform: [{ scale: 0.97 }], opacity: 0.88 },
  storyCardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 8 },
  storyAvatar: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  storyAvatarText: { color: COLORS.fg, fontSize: 11, fontWeight: "900" },
  storyTime: { color: "rgba(141,148,158,0.82)", fontSize: 10, fontVariant: ["tabular-nums"] },
  storyTitleRow: { flexDirection: "row", alignItems: "flex-start", gap: 5 },
  storyCardTitle: { flex: 1, color: COLORS.fg, fontSize: 13, lineHeight: 17, fontWeight: "800" },
  categoryBadge: { minHeight: 18, borderRadius: 5, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceRaised, paddingHorizontal: 5, alignItems: "center", justifyContent: "center" },
  categoryBadgeText: { color: COLORS.muted, fontSize: 9, lineHeight: 12, fontWeight: "800" },
  storyLocationRow: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 6 },
  storyLocation: { flex: 1, color: COLORS.muted, fontSize: 10, lineHeight: 14 },
  storyMediaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 7 },
  storyMediaLabel: { color: "rgba(141,148,158,0.9)", fontSize: 10, lineHeight: 14, flexShrink: 0 },
  ratingSummary: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  ratingBadge: { minWidth: 30, height: 20, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceRaised, paddingHorizontal: 6, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  ratingBadgeText: { color: COLORS.fg, fontSize: 10, lineHeight: 13, fontWeight: "900" },
  ratingVoters: { flexDirection: "row", alignItems: "center" },
  ratingVoterDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1, borderColor: COLORS.surfaceRaised },
  storyThumbs: { flexDirection: "row", gap: 3, marginLeft: "auto" },
  storyThumb: { width: 18, height: 18, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border, opacity: 0.78 },
  textPill: { minHeight: 20, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 7, justifyContent: "center" },
  textPillText: { color: COLORS.muted, fontSize: 10 },
  profileContent: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 24, gap: 12 },
  profileHero: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.surface, padding: 16, gap: 14 },
  profileHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  profileAvatar: { width: 58, height: 58, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  profileAvatarText: { color: COLORS.fg, fontSize: 24, fontWeight: "900" },
  profileName: { color: COLORS.fg, fontSize: 16, fontWeight: "800", lineHeight: 22, marginBottom: 3 },
  profileStats: { flexDirection: "row", gap: 8 },
  profileStat: { flex: 1, minHeight: 58, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, alignItems: "center", justifyContent: "center", padding: 8 },
  profileStatValue: { color: COLORS.fg, fontSize: 18, lineHeight: 21, fontWeight: "900", fontVariant: ["tabular-nums"] },
  profileStatLabel: { color: COLORS.muted, fontSize: 10, lineHeight: 14 },
  mahjongContent: { paddingBottom: 4, gap: 12 },
  mahjongTabs: { flexDirection: "row", borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, padding: 3, gap: 3, marginBottom: 8 },
  mahjongTab: { flex: 1, minHeight: 34, borderRadius: 6, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  mahjongTabActive: { backgroundColor: COLORS.fg },
  mahjongTabText: { color: COLORS.muted, fontSize: 10, lineHeight: 14, fontWeight: "800", textAlign: "center" },
  mahjongTabTextActive: { color: COLORS.bg },
  mahjongSectionTitle: { color: COLORS.fg, fontSize: 13, lineHeight: 18, fontWeight: "800" },
  mahjongJoinHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 },
  mahjongJoinGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  mahjongJoinPlayer: { width: "48%", minHeight: 68, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", gap: 8 },
  mahjongJoinPlayerDisabled: { opacity: 0.58 },
  mahjongPlayerAvatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  mahjongPlayerAvatarText: { color: COLORS.fg, fontSize: 13, fontWeight: "900" },
  mahjongJoinLabel: { flex: 1, color: COLORS.muted, fontSize: 11, lineHeight: 15, fontWeight: "700" },
  mahjongScoreGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  mahjongScoreCard: { width: "48%", minHeight: 70, borderWidth: 1, borderTopWidth: 3, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  mahjongScoreAvatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  mahjongScoreAvatarText: { color: COLORS.fg, fontSize: 12, fontWeight: "900" },
  mahjongScoreValue: { color: COLORS.fg, fontSize: 21, lineHeight: 26, fontWeight: "900", fontVariant: ["tabular-nums"] },
  mahjongScorePositive: { color: "#51CF66" },
  mahjongScoreNegative: { color: COLORS.danger },
  mahjongTransferSection: { gap: 8 },
  mahjongPlayerControl: { flexDirection: "row", gap: 6 },
  mahjongPlayerOption: { flex: 1, height: 38, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, alignItems: "center", justifyContent: "center" },
  mahjongPlayerOptionText: { color: COLORS.muted, fontSize: 13, fontWeight: "900" },
  mahjongAmountControl: { flexDirection: "row", alignItems: "center", gap: 6 },
  mahjongAmountButton: { width: 38, height: 38, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, alignItems: "center", justifyContent: "center" },
  mahjongAmountInputFrame: { flex: 1, height: 38, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, alignItems: "center", justifyContent: "center" },
  mahjongAmountInput: { width: "100%", height: 36, color: COLORS.fg, fontSize: 17, fontWeight: "900", textAlign: "center", paddingHorizontal: 8, fontVariant: ["tabular-nums"] },
  mahjongEndSection: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12, gap: 10 },
  mahjongEndButton: { minHeight: 44, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.surfaceRaised, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  mahjongEndButtonText: { color: COLORS.fg, fontSize: 12, fontWeight: "800" },
  mahjongEndConfirmButton: { flex: 1, minHeight: 40, borderRadius: 8, backgroundColor: COLORS.fg, alignItems: "center", justifyContent: "center" },
  mahjongEndConfirmText: { color: COLORS.bg, fontSize: 12, fontWeight: "900" },
  mahjongHistory: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12, gap: 7 },
  mahjongHistoryRow: { minHeight: 30, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  mahjongHistoryPlayers: { flexDirection: "row", alignItems: "center", gap: 7 },
  mahjongHistoryDot: { width: 8, height: 8, borderRadius: 4 },
  mahjongHistoryText: { color: COLORS.fg, fontSize: 12, fontWeight: "700" },
  mahjongHistoryAmount: { color: COLORS.muted, fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  mahjongEmptyText: { color: COLORS.muted, fontSize: 12, lineHeight: 18, textAlign: "center", paddingVertical: 34 },
  mahjongGameHistory: { gap: 8 },
  mahjongGameCard: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, padding: 11, gap: 9 },
  mahjongGameDate: { color: COLORS.muted, fontSize: 10, lineHeight: 14, fontVariant: ["tabular-nums"] },
  mahjongGameScores: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  mahjongGameScore: { width: "47%", minHeight: 24, flexDirection: "row", alignItems: "center", gap: 6 },
  mahjongGameScoreText: { color: COLORS.fg, fontSize: 12, lineHeight: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
  utilitySection: { paddingHorizontal: 2, paddingVertical: 4, gap: 10 },
  utilityTitle: { color: COLORS.fg, fontSize: 14, lineHeight: 19, fontWeight: "800" },
  utilityGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  utilityButton: { width: "31.5%", minHeight: 76, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 5 },
  utilityIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.accentSoft, alignItems: "center", justifyContent: "center" },
  utilityLabel: { width: "100%", color: COLORS.fg, fontSize: 11, lineHeight: 15, fontWeight: "700", textAlign: "center" },
  utilityCount: { color: COLORS.muted, fontSize: 10, lineHeight: 13, fontWeight: "800" },
  friendColorSection: { paddingHorizontal: 2, paddingVertical: 10, gap: 12 },
  friendColorHead: { minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  friendColorTitle: { color: COLORS.fg, fontSize: 14, lineHeight: 19, fontWeight: "800" },
  friendColorIdentity: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 },
  friendColorDot: { width: 9, height: 9, borderRadius: 5 },
  friendColorName: { color: COLORS.fg, fontSize: 12, lineHeight: 17, fontWeight: "700" },
  friendColorRole: { color: COLORS.muted, fontSize: 10, lineHeight: 14 },
  friendColorBar: { width: "100%", height: 14, borderRadius: 7, flexDirection: "row", overflow: "hidden", backgroundColor: COLORS.subtleBorder },
  friendColorSegment: { flex: 1, height: 14, borderWidth: 2, borderColor: "transparent" },
  friendColorSegmentSelected: { borderColor: COLORS.fg },
  tabBar: { flexDirection: "row", borderTopWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, paddingHorizontal: 8, paddingTop: 8 },
  tabButton: { flex: 1, minHeight: 54, borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 2 },
  tabButtonActive: { backgroundColor: COLORS.accentSoft },
  tabLabel: { color: COLORS.muted, fontSize: 10, lineHeight: 14 },
  tabLabelActive: { color: COLORS.fg, fontWeight: "800" },
  tabSpectrum: { width: 34, height: 3, marginTop: 1 },
  homeIndicator: { height: 22, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "flex-end", paddingBottom: 7 },
  homeIndicatorBar: { width: 132, height: 5, borderRadius: 3, backgroundColor: "rgba(245,239,231,0.55)" },
  modalRoot: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  storyModalRoot: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 18, paddingVertical: 28 },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.62)" },
  editSheet: { width: "100%", maxWidth: 430, maxHeight: "88%", borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderBottomWidth: 0, borderColor: COLORS.border, backgroundColor: COLORS.surface, paddingHorizontal: 18, paddingTop: 18, paddingBottom: Platform.OS === "ios" ? 34 : 20, gap: 12 },
  sheetHead: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sheetTitle: { color: COLORS.fg, fontSize: 16, lineHeight: 22, fontWeight: "800" },
  closeButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceRaised, alignItems: "center", justifyContent: "center" },
  periodControl: { flexDirection: "row", borderWidth: 1, borderColor: COLORS.border, borderRadius: 22, backgroundColor: COLORS.bg, padding: 4, gap: 6 },
  periodButton: { flex: 1, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  periodButtonActive: { backgroundColor: COLORS.fg },
  periodButtonText: { color: COLORS.muted, fontSize: 13, fontWeight: "800" },
  periodButtonTextActive: { color: COLORS.bg },
  pickMonthBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  miniIcon: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  pickMonthTitle: { color: COLORS.fg, fontSize: 14, fontWeight: "800", fontVariant: ["tabular-nums"] },
  pickWeekdays: { flexDirection: "row" },
  pickWeekday: { width: `${100 / 7}%`, color: COLORS.muted, fontSize: 10, lineHeight: 18, textAlign: "center" },
  pickGrid: { flexDirection: "row", flexWrap: "wrap" },
  pickSlot: { width: `${100 / 7}%`, padding: 2 },
  pickDay: { height: 36, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  pickDayActive: { borderColor: COLORS.accentBorder, borderRadius: 18, backgroundColor: COLORS.accentSoft },
  pickDayNight: { borderColor: "rgba(167,139,250,0.52)", backgroundColor: COLORS.night },
  pickDayMuted: { opacity: 0.25 },
  pickDayText: { color: COLORS.fg, fontSize: 11, fontWeight: "700" },
  pickDayTextActive: { fontWeight: "900" },
  sheetHint: { color: COLORS.muted, fontSize: 12, lineHeight: 17 },
  saveButton: { minHeight: 48, borderRadius: 8, backgroundColor: COLORS.fg, alignItems: "center", justifyContent: "center" },
  saveButtonText: { color: COLORS.bg, fontSize: 15, fontWeight: "800" },
  savedMessage: { position: "absolute", left: 28, right: 28, bottom: 76, minHeight: 42, borderRadius: 14, backgroundColor: COLORS.fg, alignItems: "center", justifyContent: "center", paddingVertical: 11, zIndex: 10 },
  savedMessageText: { color: COLORS.bg, textAlign: "center", fontSize: 13, fontWeight: "800" },
  storyDetailSheet: { width: "100%", maxWidth: 390, maxHeight: "78%", borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, padding: 18, shadowColor: "#000", shadowOpacity: 0.34, shadowRadius: 26, shadowOffset: { width: 0, height: 14 }, elevation: 18 },
  detailScroll: { flexShrink: 1 },
  detailScrollContent: { paddingBottom: 2 },
  detailUser: { flexDirection: "row", alignItems: "center", gap: 10 },
  detailAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  detailUserName: { color: COLORS.fg, fontSize: 15, lineHeight: 19, fontWeight: "800" },
  detailTitle: { color: COLORS.fg, fontSize: 21, lineHeight: 27, fontWeight: "900", marginTop: 16 },
  detailText: { color: COLORS.muted, fontSize: 14, lineHeight: 22, marginTop: 10 },
  detailMetaGrid: { flexDirection: "row", gap: 8, marginTop: 12 },
  detailMetaItem: { flex: 1, minHeight: 54, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, padding: 9, justifyContent: "center", gap: 5 },
  detailMetaLabel: { color: COLORS.muted, fontSize: 10, lineHeight: 13, fontWeight: "800" },
  detailMetaValue: { color: COLORS.fg, fontSize: 12, lineHeight: 16, fontWeight: "800" },
  detailMetaInput: { minHeight: 28, color: COLORS.fg, fontSize: 12, paddingVertical: 0 },
  detailMediaGrid: { flexDirection: "row", gap: 6, marginTop: 14 },
  detailMedia: { flex: 1, aspectRatio: 1, maxHeight: 112, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center", opacity: 0.72 },
  detailPhoto: { flex: 1, aspectRatio: 1, maxHeight: 112, borderRadius: 8, backgroundColor: COLORS.surfaceRaised },
  addPhotoButton: { flex: 1, aspectRatio: 1, maxHeight: 112, borderRadius: 8, borderWidth: 1, borderStyle: "dashed", borderColor: COLORS.border, backgroundColor: COLORS.surfaceRaised, alignItems: "center", justifyContent: "center", gap: 4 },
  addPhotoText: { color: COLORS.muted, fontSize: 11, fontWeight: "700" },
  fieldError: { color: USER_PALETTE.a, fontSize: 11, lineHeight: 16, marginTop: 7 },
  checkInField: { gap: 7, marginTop: 14 },
  fieldLabel: { color: COLORS.fg, fontSize: 12, lineHeight: 16, fontWeight: "800" },
  textInputFrame: { minHeight: 44, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, paddingHorizontal: 11, justifyContent: "center" },
  textInput: { minHeight: 42, color: COLORS.fg, fontSize: 13, paddingVertical: 8 },
  locationInputRow: { minHeight: 44, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 7 },
  locationInput: { flex: 1, minHeight: 42, color: COLORS.fg, fontSize: 13, paddingVertical: 8 },
  locationInputDisabled: { color: COLORS.muted },
  categoryControl: { flexDirection: "row", gap: 7 },
  categoryOption: { flex: 1, height: 42, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  categoryOptionText: { color: COLORS.muted, fontSize: 12, fontWeight: "800" },
  inlineCategoryControl: { flexDirection: "row", gap: 4 },
  inlineCategoryOption: { flex: 1, minHeight: 26, borderWidth: 1, borderColor: COLORS.border, borderRadius: 6, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  inlineCategoryText: { color: COLORS.muted, fontSize: 10, lineHeight: 13, fontWeight: "800" },
  participantPicker: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  participantChip: { minWidth: 58, minHeight: 34, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 9 },
  participantChipReadonly: { opacity: 0.9 },
  participantDot: { width: 9, height: 9, borderRadius: 5 },
  participantChipText: { color: COLORS.muted, fontSize: 12, lineHeight: 16, fontWeight: "900" },
  ratingControl: { flexDirection: "row", gap: 7 },
  ratingOption: { flex: 1, height: 44, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  ratingOptionText: { color: COLORS.muted, fontSize: 13, fontWeight: "900" },
  ratingOptionVoters: { flexDirection: "row", alignItems: "center" },
  ratingOptionVoter: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: COLORS.bg },
  recordTextInput: { minHeight: 72, textAlignVertical: "top" },
  checkInSaveButton: { minHeight: 48, borderRadius: 8, backgroundColor: COLORS.fg, alignItems: "center", justifyContent: "center", marginTop: 10 },
  checkInSaveText: { color: COLORS.bg, fontSize: 14, fontWeight: "900" },
  secondaryDangerButton: { minHeight: 40, borderWidth: 1, borderColor: "rgba(255,107,107,0.32)", borderRadius: 8, alignItems: "center", justifyContent: "center", marginTop: 8 },
  secondaryDangerText: { color: COLORS.danger, fontSize: 12, lineHeight: 16, fontWeight: "800" },
  ownerSaveButton: { minHeight: 44, borderWidth: 1, borderColor: COLORS.accentBorder, borderRadius: 8, backgroundColor: COLORS.accentSoft, alignItems: "center", justifyContent: "center", marginTop: 10 },
  ownerSaveText: { color: COLORS.fg, fontSize: 13, lineHeight: 17, fontWeight: "900" },
  memberRecordList: { gap: 8, marginTop: 16 },
  memberRecordCard: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, padding: 10, gap: 8 },
  memberRecordHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  memberRecordAvatar: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  memberRecordName: { flex: 1, color: COLORS.fg, fontSize: 12, lineHeight: 16, fontWeight: "800" },
  memberRecordRating: { color: COLORS.muted, fontSize: 12, lineHeight: 16, fontWeight: "900" },
  memberRecordEmpty: { color: COLORS.muted, fontSize: 11, lineHeight: 16 },
  memberRecordText: { color: COLORS.fg, fontSize: 12, lineHeight: 18 },
  memberRecordPhotos: { flexDirection: "row", gap: 6 },
  memberRecordPhoto: { width: 58, height: 58, borderRadius: 8, backgroundColor: COLORS.surfaceRaised, alignItems: "center", justifyContent: "center" },
  consensusCard: { minHeight: 92, borderWidth: 1, borderLeftWidth: 3, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.bg, padding: 11, gap: 8 },
  consensusCardHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  consensusTitle: { flex: 1, color: COLORS.fg, fontSize: 14, lineHeight: 19, fontWeight: "900" },
  consensusBadge: { minHeight: 24, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  consensusBadgeText: { fontSize: 11, lineHeight: 15, fontWeight: "900" },
  emptyConsensus: { minHeight: 160, alignItems: "center", justifyContent: "center", gap: 10 },
  emptyConsensusText: { color: COLORS.muted, fontSize: 13, lineHeight: 18, fontWeight: "700" },
  deleteStoryButton: { minHeight: 44, borderWidth: 1, borderColor: "rgba(255,107,107,0.38)", borderRadius: 8, backgroundColor: "rgba(255,107,107,0.06)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, marginTop: 8 },
  deleteStoryText: { color: COLORS.danger, fontSize: 13, fontWeight: "800" },
  deleteConfirmPanel: { borderWidth: 1, borderColor: "rgba(255,107,107,0.38)", borderRadius: 8, backgroundColor: "rgba(255,107,107,0.06)", padding: 11, gap: 10, marginTop: 8 },
  deleteConfirmText: { color: COLORS.fg, fontSize: 12, lineHeight: 17, textAlign: "center" },
  deleteConfirmActions: { flexDirection: "row", gap: 8 },
  deleteCancelButton: { flex: 1, minHeight: 40, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, backgroundColor: COLORS.surfaceRaised, alignItems: "center", justifyContent: "center" },
  deleteCancelText: { color: COLORS.fg, fontSize: 12, fontWeight: "800" },
  deleteConfirmButton: { flex: 1, minHeight: 40, borderRadius: 8, backgroundColor: COLORS.danger, alignItems: "center", justifyContent: "center" },
  deleteConfirmButtonText: { color: COLORS.bg, fontSize: 12, fontWeight: "900" },
  buttonDisabled: { opacity: 0.58 }
});
