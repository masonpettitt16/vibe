export type PrivacyAudience = "Everyone" | "Friends" | "School" | "Nobody";

export type SchoolProfile = {
  id: string;
  name: string;
  badge: string | null;
  admins: string[];
  moderators: string[];
  privacy: {
    directory: PrivacyAudience;
    feed: PrivacyAudience;
  };
};

export type TimetableEntry = {
  id: string;
  subjectId: string;
  classId: string;
  weekday: number;
  startsAt: string;
  endsAt: string;
  room?: string;
};

export type Subject = { id: string; name: string; color: string };
export type ClassGroup = {
  id: string;
  name: string;
  subjectId: string;
  memberIds: string[];
  communityId?: string;
};

export type TimetableProfile = {
  year?: string;
  timezone: string;
  entries: TimetableEntry[];
  subjects: Subject[];
  classes: ClassGroup[];
  privacy: {
    visibility: PrivacyAudience;
    showClassmates: boolean;
  };
};

export type CommunityProfile = {
  id: string;
  name: string;
  ownerId: string;
  moderatorIds: string[];
  memberIds: string[];
  postIds: string[];
  rules: string[];
  privacy: "public" | "private";
  reportIds: string[];
};
