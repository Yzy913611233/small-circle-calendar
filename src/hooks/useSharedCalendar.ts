import { useEffect, useMemo, useState } from "react";
import { CalendarRepository } from "../data/calendarRepository";
import { localCalendarRepository } from "../data/localCalendarRepository";
import { cloneAccounts, findCommonAvailability, indexAvailability, toggleAvailability } from "../domain/sharedCalendar";
import { Account, AccountId, DayPeriod, USER_PALETTE } from "../prototypeData";

export type SaveState = "idle" | "saving" | "saved" | "error";

export function useSharedCalendar(initialAccounts: Record<AccountId, Account>, repository: CalendarRepository = localCalendarRepository) {
  const [accounts, setAccounts] = useState(() => cloneAccounts(initialAccounts));
  const [saveState, setSaveState] = useState<SaveState>("idle");

  useEffect(() => {
    repository.load().then((snapshot) => {
      if (snapshot?.accounts) {
        const accounts = cloneAccounts({ ...initialAccounts, ...snapshot.accounts });
        (Object.keys(accounts) as AccountId[]).forEach((id) => {
          accounts[id].color = USER_PALETTE[id];
        });
        setAccounts(accounts);
      }
    }).catch(() => setSaveState("error"));
  }, [repository]);

  const availability = useMemo(() => indexAvailability(accounts), [accounts]);
  const commonAvailability = useMemo(() => findCommonAvailability(accounts), [accounts]);

  const toggleDate = (accountId: AccountId, period: DayPeriod, date: string) => {
    setAccounts((current) => toggleAvailability(current, accountId, period, date));
    setSaveState("idle");
  };

  const save = async () => {
    setSaveState("saving");
    try {
      await repository.save({ accounts, updatedAt: new Date().toISOString() });
      setSaveState("saved");
      return true;
    } catch {
      setSaveState("error");
      return false;
    }
  };

  return { accounts, availability, commonAvailability, saveState, toggleDate, save };
}
