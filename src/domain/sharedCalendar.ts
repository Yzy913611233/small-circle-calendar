import { Account, AccountId, DayPeriod } from "../prototypeData";

export type AvailabilityPerson = {
  account: Account;
  day: boolean;
  night: boolean;
};

export type CommonAvailability = {
  date: string;
  period: DayPeriod;
  accountIds: AccountId[];
};

export function cloneAccounts(accounts: Record<AccountId, Account>) {
  return JSON.parse(JSON.stringify(accounts)) as Record<AccountId, Account>;
}

export function toggleAvailability(accounts: Record<AccountId, Account>, accountId: AccountId, period: DayPeriod, date: string) {
  const next = cloneAccounts(accounts);
  const values = next[accountId][period];
  next[accountId][period] = values.includes(date)
    ? values.filter((value) => value !== date)
    : [...values, date].sort();
  return next;
}

export function indexAvailability(accounts: Record<AccountId, Account>) {
  const result: Record<string, AvailabilityPerson[]> = {};
  (Object.values(accounts) as Account[]).forEach((account) => {
    const allDates = new Set([...account.day, ...account.night]);
    allDates.forEach((date) => {
      result[date] = result[date] ?? [];
      result[date].push({ account, day: account.day.includes(date), night: account.night.includes(date) });
    });
  });
  return result;
}

export function findCommonAvailability(accounts: Record<AccountId, Account>, minimumParticipants = 2): CommonAvailability[] {
  const indexed = indexAvailability(accounts);
  const result: CommonAvailability[] = [];
  Object.entries(indexed).forEach(([date, people]) => {
    (["day", "night"] as DayPeriod[]).forEach((period) => {
      const accountIds = people.filter((person) => person[period]).map((person) => person.account.id);
      if (accountIds.length >= minimumParticipants) result.push({ date, period, accountIds });
    });
  });
  return result.sort((left, right) => left.date.localeCompare(right.date));
}
