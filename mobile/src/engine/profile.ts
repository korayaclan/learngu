import { db } from "./db";
import type { Profile } from "./prisma-types";
import { isLanguageCode } from "@/lib/languages";
import type { ProfileDTO } from "@/lib/profile-types";
import { targetPack, type TargetPack } from "@/lib/prompts/target";
import { isTargetLanguageCode } from "@/lib/target-languages";
import { UserError } from "@/lib/user-error";

export const PROFILE_COOKIE = "lg_profile";

export type { Profile };

function getStoredProfileId(): number {
  try {
    const raw = localStorage.getItem(PROFILE_COOKIE);
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export async function getActiveProfile(): Promise<Profile | null> {
  const id = getStoredProfileId();
  if (id > 0) {
    const p = await db.profile.findUnique({ where: { id } });
    if (p) return p;
  }
  return db.profile.findFirst({ orderBy: { lastUsedAt: "desc" } });
}

export async function getProfile(): Promise<Profile> {
  const p = await getActiveProfile();
  if (!p) throw new UserError("noProfile", 409);
  return p;
}

export async function getTargetPack(): Promise<TargetPack> {
  return targetPack((await getActiveProfile())?.targetLanguage);
}

export async function getProfileId(): Promise<number> {
  return (await getProfile()).id;
}

export async function selectProfile(id: number): Promise<Profile> {
  const p = await db.profile.update({ where: { id }, data: { lastUsedAt: new Date() } });
  localStorage.setItem(PROFILE_COOKIE, String(p.id));
  window.dispatchEvent(new Event("learngu:profile-changed"));
  return p;
}

export type ProfileInput = {
  name?: unknown;
  avatar?: unknown;
  nativeLanguage?: unknown;
  targetLanguage?: unknown;
};

const MAX_NAME = 40;

export function parseProfileInput(input: ProfileInput, { partial }: { partial: boolean }) {
  const data: { name?: string; avatar?: string; nativeLanguage?: string; targetLanguage?: string } = {};
  if (input.name !== undefined || !partial) {
    const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_NAME);
    if (!name) throw new UserError("profileNameRequired");
    data.name = name;
  }
  if (input.avatar !== undefined) {
    const avatar = String(input.avatar).trim();
    const one = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(avatar)];
    if (one.length === 1 && avatar.length <= 16) data.avatar = avatar;
  }
  if (input.nativeLanguage !== undefined || !partial) {
    if (!isLanguageCode(input.nativeLanguage)) throw new UserError("profileLanguage");
    data.nativeLanguage = input.nativeLanguage;
  }
  if (input.targetLanguage !== undefined || !partial) {
    if (!isTargetLanguageCode(input.targetLanguage, { availableOnly: true })) throw new UserError("profileLanguage");
    data.targetLanguage = input.targetLanguage;
  }
  if (data.nativeLanguage && data.targetLanguage && data.nativeLanguage === data.targetLanguage) {
    throw new UserError("profileSameLanguage");
  }
  return data;
}

export async function listProfileDTOs(): Promise<ProfileDTO[]> {
  const [profiles, active] = await Promise.all([
    db.profile.findMany({
      orderBy: [{ lastUsedAt: "desc" }, { id: "asc" }],
      include: { _count: { select: { cards: true, lessons: true, conversations: true } } },
    }),
    getActiveProfile(),
  ]);
  return profiles.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    nativeLanguage: p.nativeLanguage,
    targetLanguage: p.targetLanguage,
    cefrLevel: p.cefrLevel,
    streakDays: p.streakDays,
    placementDone: p.placementDone,
    counts: { cards: p._count.cards, lessons: p._count.lessons, conversations: p._count.conversations },
    active: p.id === active?.id,
  }));
}

export async function deleteProfile(id: number) {
  const active = await getActiveProfile();
  await db.profile.delete({ where: { id } });
  if (active?.id === id) {
    localStorage.removeItem(PROFILE_COOKIE);
    window.dispatchEvent(new Event("learngu:profile-changed"));
  }
}
