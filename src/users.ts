export type UserProfile = {
  id: string;
  displayName: string;
  selfLabel: string;
  color: string;
};

export const CURRENT_USER_ID = "u-yue";
export const CURRENT_USER_COLOR = "#14532D";

export const initialUsers: UserProfile[] = [
  {
    id: CURRENT_USER_ID,
    displayName: "岳",
    selfLabel: "我",
    color: CURRENT_USER_COLOR
  }
];

export function getMemberLabel(user: UserProfile | undefined, currentUserId = CURRENT_USER_ID) {
  if (!user) return "未知成员";
  return user.id === currentUserId ? user.selfLabel : user.displayName;
}

export function getSharedMemberLabel(user: UserProfile | undefined) {
  return user?.displayName ?? "未知成员";
}

export function createUserProfile(name: string, color: string): UserProfile {
  return {
    id: `user-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    displayName: name,
    selfLabel: name,
    color
  };
}
