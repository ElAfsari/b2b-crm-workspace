import { addDays, localToday } from "./logic";
import type { Activity, CrmData } from "./types";

type Records = Omit<CrmData, "activities" | "conversations"> & {
  activities: Omit<Activity, "date">[];
};

const records: Records = {
  accounts: [
    { id: "a1", name: "Maison Atlas", region: "France" },
    { id: "a2", name: "Northstar Retail", region: "UK" },
    { id: "a3", name: "Studio Meridian", region: "Italy" },
    { id: "a4", name: "Maison Opaline", region: "France" },
    { id: "a5", name: "Hudson & Vale", region: "USA" },
    { id: "a6", name: "Nordlicht Studio", region: "Germany" },
  ],
  contacts: [
    { id: "c1", account: "a1", name: "Alex Martin", email: "contact1@example.test" },
    { id: "c2", account: "a2", name: "Jamie Brooks", email: "contact2@example.test" },
    { id: "c3", account: "a3", name: "Sofia Rossi", email: "contact3@example.test" },
    { id: "c4", account: "a4", name: "Camille Laurent", email: "contact4@example.test" },
    { id: "c5", account: "a5", name: "Jordan Lee", email: "contact5@example.test" },
    { id: "c6", account: "a6", name: "Lena Weber", email: "contact6@example.test" },
  ],
  activities: [
    { id: "v1", account: "a1", type: "Meeting", note: "Discussed seasonal requirements" },
    { id: "v2", account: "a2", type: "Email", note: "Shared partnership overview" },
    { id: "v3", account: "a3", type: "Call", note: "Confirmed product preferences" },
    { id: "v4", account: "a4", type: "Meeting", note: "Reviewed onboarding needs" },
    { id: "v5", account: "a5", type: "Email", note: "Sent sample catalogue" },
    { id: "v6", account: "a6", type: "Call", note: "Discussed next steps" },
  ],
  tasks: [
    { id: "t1", account: "a1", title: "Send meeting summary", due: "2027-01-08", status: "Open", priority: "Medium" },
    { id: "t2", account: "a2", title: "Confirm next meeting", due: "2027-01-09", status: "Open", priority: "Medium" },
    { id: "t3", account: "a3", title: "Review catalogue", due: "2027-01-10", status: "Completed", priority: "Medium" },
    { id: "t4", account: "a4", title: "Prepare onboarding checklist", due: "2027-01-11", status: "Open", priority: "Medium" },
    { id: "t5", account: "a5", title: "Follow up on proposal", due: "2027-01-12", status: "Open", priority: "Medium" },
    { id: "t6", account: "a6", title: "Update contact details", due: "2027-01-13", status: "Completed", priority: "Medium" },
  ],};

/** Synthetic demo records, dated around today so the demo never looks stale. */
export function createSeed(now = new Date()): CrmData {
  const today = localToday(now);
  return {
    accounts: records.accounts,
    contacts: records.contacts,
    conversations: [],
    activities: records.activities.map((activity, index) => ({
      ...activity,
      date: new Date(now.getTime() - (index + 1) * 86_400_000).toISOString(),
    })),
    tasks: records.tasks.map((task, index) => ({ ...task, due: addDays(today, index - 1) })),
  };
}
