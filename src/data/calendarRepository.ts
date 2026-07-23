import { Account, AccountId } from "../prototypeData";

export type CalendarSnapshot = {
  accounts: Record<AccountId, Account>;
  updatedAt: string;
};

export interface CalendarRepository {
  load(): Promise<CalendarSnapshot | null>;
  save(snapshot: CalendarSnapshot): Promise<void>;
}
