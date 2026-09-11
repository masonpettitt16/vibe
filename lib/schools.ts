export type SchoolOption = {
  id: string;
  name: string;
  badge: string | null;
};

export const schoolOptions: SchoolOption[] = [
  { id: "kings-interhigh", name: "King's InterHigh", badge: "KIH" },
  { id: "central-academy", name: "Central Academy", badge: "CA" },
  { id: "central-high", name: "Central High", badge: "CH" },
  { id: "northside-school", name: "Northside School", badge: null },
  { id: "riverside-college", name: "Riverside College", badge: null },
];
