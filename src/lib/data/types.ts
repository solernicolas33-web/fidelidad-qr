export type BusinessSummary = {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  primary_color: string;
};

export type StaffRole = "owner" | "staff";

export type StaffMembership = {
  role: StaffRole;
  business: BusinessSummary;
};

export type CustomerCard = {
  id: string;
  current_stamps: number;
  stamps_target: number;
  business: BusinessSummary & { reward_description: string };
};
