export type AccountId = "a" | "b" | "c" | "d";
export type DayPeriod = "day" | "night";
export type StoryCategory = "美食" | "住宿" | "娱乐";

export const USER_PALETTE: Record<AccountId, string> = {
  a: "#FF6B6B",
  b: "#4DABF7",
  c: "#A78BFA",
  d: "#51CF66"
};

export type Account = {
  id: AccountId;
  label: string;
  short: string;
  color: string;
  day: string[];
  night: string[];
};

export type Story = {
  id: string;
  userId: AccountId;
  userName: string;
  userColor: string;
  time: string;
  title: string;
  text: string;
  mediaCount: number;
  type: "image" | "text" | "music";
  side: "left" | "right";
  category?: StoryCategory;
  participantIds?: AccountId[];
};

export type StoryDay = {
  id: string;
  label: string;
  subLabel: string;
  stories: Story[];
};

export const initialAccounts: Record<AccountId, Account> = {
  a: {
    id: "a",
    label: "用户 A",
    short: "A",
    color: USER_PALETTE.a,
    day: ["2026-07-02", "2026-07-04", "2026-07-07", "2026-07-27"],
    night: ["2026-07-04", "2026-07-12", "2026-07-27"]
  },
  b: {
    id: "b",
    label: "用户 B",
    short: "B",
    color: USER_PALETTE.b,
    day: ["2026-07-04", "2026-07-13", "2026-07-22"],
    night: ["2026-07-08", "2026-07-22", "2026-07-27"]
  },
  c: {
    id: "c",
    label: "用户 C",
    short: "C",
    color: USER_PALETTE.c,
    day: ["2026-07-03", "2026-07-04", "2026-07-13", "2026-07-27"],
    night: ["2026-07-06", "2026-07-13"]
  },
  d: {
    id: "d",
    label: "用户 D",
    short: "D",
    color: USER_PALETTE.d,
    day: [],
    night: []
  }
};

export const storyDays: StoryDay[] = [
  {
    id: "2026-07-01",
    label: "今天",
    subLabel: "7.1",
    stories: [
      { id: "s1", userId: "a", userName: "A", userColor: "#c8754a", time: "20:30", title: "建党节记录", text: "致敬伟大的祖国，愿未来越来越好。今天把照片留在小圈里，像给时间打一个结。", mediaCount: 3, type: "image", side: "left" },
      { id: "s2", userId: "b", userName: "B", userColor: "#b9afa4", time: "21:45", title: "夜跑打卡", text: "晚风很舒服，跑完沿着河边慢慢走了一段。坚持这件事，最好有人一起看见。", mediaCount: 1, type: "image", side: "right" }
    ]
  },
  {
    id: "2026-06-30",
    label: "6.30",
    subLabel: "周一",
    stories: [
      { id: "s3", userId: "c", userName: "C", userColor: "#3a2a22", time: "19:20", title: "咖啡续命", text: "一杯冰美式，开启能量模式。今天没有大事，但小事也值得被记住。", mediaCount: 1, type: "image", side: "left" },
      { id: "s4", userId: "a", userName: "A", userColor: "#c8754a", time: "22:10", title: "晚间计划", text: "把周末想做的三件事写下来，明天再约大家一起确认时间。", mediaCount: 0, type: "text", side: "right" }
    ]
  },
  {
    id: "2026-06-28",
    label: "6.28",
    subLabel: "周六",
    stories: [
      { id: "s5", userId: "b", userName: "B", userColor: "#b9afa4", time: "16:05", title: "雨后散步", text: "路面还有一点湿，树叶很亮。拍了三张照片，等下次见面再讲。", mediaCount: 3, type: "image", side: "right" }
    ]
  },
  {
    id: "2026-06-24",
    label: "6.24",
    subLabel: "周二",
    stories: [
      { id: "s6", userId: "c", userName: "C", userColor: "#b9afa4", time: "18:40", title: "歌单循环", text: "今天循环同一首歌。适合收尾，也适合把心情放慢一点。", mediaCount: 0, type: "music", side: "left" }
    ]
  },
  {
    id: "2026-06-22",
    label: "6.22",
    subLabel: "周日",
    stories: [
      { id: "s7", userId: "a", userName: "A", userColor: "#c8754a", time: "10:18", title: "早午餐窗口", text: "临时多出一个空闲上午，最后把早午餐拖成了下午茶。时间树里这种小插曲最适合留一笔。", mediaCount: 2, type: "image", side: "right" },
      { id: "s8", userId: "b", userName: "B", userColor: "#b9afa4", time: "15:42", title: "书店偶遇", text: "翻到一本旧地图册，突然想把下次周末计划放到城南。先记下来，等大家有空再约。", mediaCount: 1, type: "image", side: "left" }
    ]
  },
  {
    id: "2026-06-19",
    label: "6.19",
    subLabel: "周四",
    stories: [
      { id: "s9", userId: "c", userName: "C", userColor: "#b9afa4", time: "21:12", title: "临时电影局", text: "发现大家晚上都有一点空，于是把原本各自回家的路改成了一场电影。", mediaCount: 0, type: "text", side: "left" }
    ]
  },
  {
    id: "2026-06-15",
    label: "6.15",
    subLabel: "周日",
    stories: [
      { id: "s10", userId: "b", userName: "B", userColor: "#b9afa4", time: "09:35", title: "晨跑路线", text: "今天换了一条路，桥下风很大。以后可以把周日早上的空闲固定成运动时间。", mediaCount: 3, type: "image", side: "right" },
      { id: "s11", userId: "a", userName: "A", userColor: "#c8754a", time: "20:06", title: "晚饭复盘", text: "把这周每个人能碰上的时间重新看了一遍，发现周三晚上其实最稳定。", mediaCount: 0, type: "text", side: "left" }
    ]
  },
  {
    id: "2026-06-11",
    label: "6.11",
    subLabel: "周三",
    stories: [
      { id: "s12", userId: "c", userName: "C", userColor: "#3a2a22", time: "18:25", title: "下班后小聚", text: "没有提前计划，但三个人的夜晚刚好重合。以后这种共同空闲应该被首页更快发现。", mediaCount: 2, type: "image", side: "right" }
    ]
  },
  {
    id: "2026-06-08",
    label: "6.08",
    subLabel: "周日",
    stories: [
      { id: "s13", userId: "a", userName: "A", userColor: "#c8754a", time: "14:00", title: "公园长椅", text: "天气刚好，坐了很久。没有照片也可以是一条记录，只要它能被朋友看见。", mediaCount: 0, type: "text", side: "left" },
      { id: "s14", userId: "b", userName: "B", userColor: "#b9afa4", time: "16:48", title: "冰淇淋补给", text: "从散步变成补给站打卡，顺手给下次聚会记了一个地点。", mediaCount: 1, type: "image", side: "right" }
    ]
  }
];
