import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "./cf";
import { faqs, plans, posts, releases } from "@/db/schema";

export const getActivePlans = () =>
  getDb().query.plans.findMany({ where: eq(plans.active, true), orderBy: asc(plans.sortOrder) });

export const getFaqs = () => getDb().query.faqs.findMany({ orderBy: asc(faqs.sortOrder) });

export const getPublishedReleases = () =>
  getDb().query.releases.findMany({
    where: eq(releases.published, true),
    orderBy: desc(releases.createdAt),
  });

export const getPublishedPosts = () =>
  getDb().query.posts.findMany({
    where: eq(posts.published, true),
    orderBy: desc(posts.publishedAt),
  });
