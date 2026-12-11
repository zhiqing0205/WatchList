// Centralized status configuration
// Harmonized for Danmaku Video Platform (public) & Home Energy Dashboard (admin)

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

// High-contrast dark-mode badge styles (used on dark surfaces & poster overlays)
export const STATUS_BADGE_COLORS: Record<StatusValue, string> = {
  airing: "bg-[#F27D62] text-[#0B0D12]",
  upcoming: "bg-[#38BDF8] text-[#0B0D12]",
  watching: "bg-[#F2C14E] text-[#0B0D12]",
  completed: "bg-[#4ADE80] text-[#0B0D12]",
  planned: "bg-[#A78BFA] text-[#0B0D12]",
  on_hold: "bg-[#2B3444] text-[#F5F2E9]",
  dropped: "bg-[#EF4444] text-[#FFFDF7]",
};

// HEX colors for charts & strips
export const STATUS_HEX_COLORS: Record<StatusValue, string> = {
  airing: "#F27D62",
  upcoming: "#38BDF8",
  watching: "#C6FF3D",
  completed: "#4ADE80",
  planned: "#FFB547",
  on_hold: "#8B98A8",
  dropped: "#EF4444",
};

// Dropdown config with dot and background styling
export const STATUS_DROPDOWN_CONFIG: {
  value: StatusValue;
  label: string;
  dot: string;
  bg: string;
}[] = [
  { value: "airing", label: "热映中", dot: "bg-[#F27D62]", bg: "bg-[#F27D62]/15 text-[#F27D62] border-[#F27D62]/35" },
  { value: "upcoming", label: "待播", dot: "bg-[#38BDF8]", bg: "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/35" },
  { value: "watching", label: "在看", dot: "bg-[#C6FF3D]", bg: "bg-[#C6FF3D]/15 text-[#C6FF3D] border-[#C6FF3D]/35" },
  { value: "planned", label: "想看", dot: "bg-[#FFB547]", bg: "bg-[#FFB547]/15 text-[#FFB547] border-[#FFB547]/35" },
  { value: "completed", label: "已看", dot: "bg-[#4ADE80]", bg: "bg-[#4ADE80]/15 text-[#4ADE80] border-[#4ADE80]/35" },
  { value: "on_hold", label: "搁置", dot: "bg-[#8B98A8]", bg: "bg-[#8B98A8]/15 text-[#8B98A8] border-[#8B98A8]/35" },
  { value: "dropped", label: "弃剧", dot: "bg-[#EF4444]", bg: "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35" },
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
