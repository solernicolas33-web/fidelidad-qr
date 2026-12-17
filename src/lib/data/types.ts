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

export type MenuItem = { name: string; price?: string; description?: string };

export type Business = BusinessSummary & {
  banner_url: string | null;
  menu_image_url: string | null;
  menu_items: MenuItem[];
  reward_description: string;
  stamps_required: number;
  stamp_cooldown_minutes: number;
};

export type OfferSegment = "all" | "in_progress" | "reward_ready";

export type Offer = {
  id: string;
  title: string;
  body: string;
  target_segment: OfferSegment;
  active: boolean;
};

export type TeamMember = {
  membership_id: string;
  user_id: string;
  role: StaffRole;
  full_name: string | null;
};
