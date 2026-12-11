// Centralized status configuration
// All status labels, colors, icons, and ordering defined in one place

export const STATUS_VALUES = [
  "airing",
  "upcoming",
  "watching",
  "completed",
  "planned",
  "on_hold",
  "dropped",
] as const;

export type StatusValue = (typeof STATUS_VALUES)[number];

export const STATUS_LABELS: Record<StatusValue, string> = {
  airing: "热映中",
  upcoming: "待播",
  watching: "在看",
  completed: "已看",
  planned: "想看",
  on_hold: "搁置",
  dropped: "弃剧",
};

// Tailwind background classes for badges (harmonized with Movie Rating Community palette)
export const STATUS_BADGE_COLORS: Record<StatusValue, string> = {
  airing: "bg-[#C85F49]",
  upcoming: "bg-[#236B70]",
  watching: "bg-[#203943]",
  completed: "bg-[#65755F]",
  planned: "bg-[#B57F27]",
  on_hold: "bg-[#667178]",
  dropped: "bg-[#9E473B]",
};

// HEX colors for charts
export const STATUS_HEX_COLORS: Record<StatusValue, string> = {
  airing: "#C85F49",
  upcoming: "#236B70",
  watching: "#203943",
  completed: "#83927D",
  planned: "#D49A3A",
  on_hold: "#667178",
  dropped: "#9E473B",
};

// Dropdown config with dot and background styling
export const STATUS_DROPDOWN_CONFIG: {
  value: StatusValue;
  label: string;
  dot: string;
  bg: string;
}[] = [
  { value: "airing", label: "热映中", dot: "bg-[#C85F49]", bg: "bg-[#C85F49]/10 text-[#C85F49] border-[#C85F49]/30" },
  { value: "upcoming", label: "待播", dot: "bg-[#236B70]", bg: "bg-[#236B70]/10 text-[#236B70] dark:text-[#4B9DA3] border-[#236B70]/30" },
  { value: "watching", label: "在看", dot: "bg-[#203943]", bg: "bg-[#203943]/10 text-[#203943] dark:bg-[#4B9DA3]/15 dark:text-[#98B4BE] border-[#203943]/30" },
  { value: "planned", label: "想看", dot: "bg-[#D49A3A]", bg: "bg-[#D49A3A]/15 text-[#9C6C1B] dark:text-[#E0AC52] border-[#D49A3A]/35" },
  { value: "completed", label: "已看", dot: "bg-[#83927D]", bg: "bg-[#83927D]/15 text-[#53614E] dark:text-[#98A992] border-[#83927D]/35" },
  { value: "on_hold", label: "搁置", dot: "bg-[#667178]", bg: "bg-[#667178]/10 text-[#667178] dark:text-[#9AA8B0] border-[#667178]/30" },
  { value: "dropped", label: "弃剧", dot: "bg-[#9E473B]", bg: "bg-[#9E473B]/10 text-[#9E473B] dark:text-[#DC6B57] border-[#9E473B]/30" },
];

// Default status ordering for homepage grouped view
export const HOMEPAGE_STATUS_ORDER: StatusValue[] = [
  "airing",
  "upcoming",
  "watching",
  "planned",
  "completed",
  "on_hold",
];

// Filter bar status options (without "dropped")
export const FILTER_STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "全部" },
  { value: "airing", label: "热映中" },
  { value: "upcoming", label: "待播" },
  { value: "watching", label: "在看" },
  { value: "completed", label: "已看" },
  { value: "planned", label: "想看" },
  { value: "on_hold", label: "搁置" },
];
