import { getUsersCollection } from "@/lib/firebase-admin";
import { VERIFIED_PLACEMENTS, VERIFIED_VENUES } from "@/lib/network-data";

export interface LatestVenueItem {
  id: string;
  name: string;
  city: string;
  address: string;
  category: string;
  description: string;
  photoUrl: string;
  uploadedAt: string | null;
}

export interface LatestArtworkItem {
  id: string;
  title: string;
  artistName: string;
  collectionName: string;
  type: string;
  technique: string;
  price: string | null;
  currencyCode: string;
  dimensions: string | null;
  imageUrl: string;
  uploadedAt: string | null;
}

export interface LatestUploadsPayload {
  venues: LatestVenueItem[];
  artworks: LatestArtworkItem[];
  source: "firestore" | "fallback";
  fetchedAt: string;
}

const DEFAULT_LIMIT = 10;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

let cachedResult: { limit: number; expiresAt: number; payload: LatestUploadsPayload } | null = null;

function toMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof value === "object") {
    const obj = value as { toMillis?: () => number; _seconds?: number; seconds?: number };
    if (typeof obj.toMillis === "function") return obj.toMillis();
    if (typeof obj._seconds === "number") return obj._seconds * 1000;
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
  }
  return 0;
}

function getFallbackPayload(limit: number): LatestUploadsPayload {
  const venues: LatestVenueItem[] = VERIFIED_VENUES.slice(0, limit).map((v) => ({
    id: v.id,
    name: v.name,
    city: v.neighborhood,
    address: v.address,
    category: v.category,
    description: v.description,
    photoUrl: v.photoUrl,
    uploadedAt: null,
  }));

  const artworks: LatestArtworkItem[] = VERIFIED_PLACEMENTS.slice(0, limit).map((a) => ({
    id: a.id,
    title: a.artworkTitle,
    artistName: a.artistName,
    collectionName: a.collectionName,
    type: "Contemporary Art",
    technique: "",
    price: null,
    currencyCode: "GBP",
    dimensions: null,
    imageUrl: a.artworkUrl,
    uploadedAt: null,
  }));

  return {
    venues,
    artworks,
    source: "fallback",
    fetchedAt: new Date().toISOString(),
  };
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isInternalOrPlaceholderVenue(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  if (normalized.length <= 2) return true;
  if (normalized.includes("warehouse") && normalized.includes("artb2b")) return true;
  if (normalized === "test" || normalized.startsWith("test ")) return true;
  return false;
}

export async function getLatestUploads(limit = DEFAULT_LIMIT): Promise<LatestUploadsPayload> {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));

  if (cachedResult && cachedResult.limit === safeLimit && Date.now() < cachedResult.expiresAt) {
    return cachedResult.payload;
  }

  const usersCol = getUsersCollection();
  if (!usersCol) {
    return getFallbackPayload(safeLimit);
  }

  try {
    const snap = await usersCol.get();

    const venueCandidates: Array<LatestVenueItem & { sortMs: number }> = [];
    const artworkCandidates: Array<LatestArtworkItem & { artistKey: string; sortMs: number }> = [];

    for (const doc of snap.docs) {
      const data = doc.data() as Record<string, unknown>;
      const userCreatedMs = toMillis(data.createdAt);

      // 1. Extract venues
      const rawVenues: unknown[] = Array.isArray(data.venues)
        ? data.venues
        : data.venueInfo
          ? [data.venueInfo]
          : [];

      for (const item of rawVenues) {
        if (!item || typeof item !== "object") continue;
        const v = item as Record<string, unknown>;
        if (v.venueStatus !== 15) continue;

        const name = cleanString(v.name);
        if (!name || isInternalOrPlaceholderVenue(name)) continue;

        const photos = Array.isArray(v.photos)
          ? (v.photos as Array<Record<string, unknown>>).filter(
              (p) => p && typeof p.url === "string" && p.url.startsWith("http")
            )
          : [];
        if (photos.length === 0) continue;

        const latestPhotoMs = Math.max(0, ...photos.map((p) => toMillis(p.dateAdded)));
        const venueCreatedMs = toMillis(v.createdAt);
        const sortMs = venueCreatedMs || latestPhotoMs || userCreatedMs;

        const addressObj = (v.address && typeof v.address === "object"
          ? v.address
          : {}) as Record<string, unknown>;
        const city =
          cleanString(addressObj.city) ||
          cleanString(addressObj.province) ||
          cleanString(addressObj.country) ||
          "London";
        const address =
          cleanString(addressObj.formattedAddress) ||
          [cleanString(addressObj.number), cleanString(addressObj.address), city]
            .filter(Boolean)
            .join(" ");

        const typeList = Array.isArray(v.typeOfVenue)
          ? (v.typeOfVenue as unknown[])
              .map((t) => cleanString(t))
              .filter(Boolean)
          : [];
        const category = typeList[0] || "Creative Space";

        const description =
          cleanString(v.aboutYou) ||
          cleanString(v.description) ||
          `${category} in ${city} hosting rotating contemporary art from the ARTB2B network.`;

        venueCandidates.push({
          id: cleanString(v.id) || `${doc.id}-${name}`,
          name,
          city,
          address,
          category,
          description,
          photoUrl: cleanString(photos[0].url),
          uploadedAt: sortMs ? new Date(sortMs).toISOString() : null,
          sortMs,
        });
      }

      // 2. Extract artworks
      const artInfo =
        data.artInfo && typeof data.artInfo === "object"
          ? (data.artInfo as Record<string, unknown>)
          : null;
      if (!artInfo || !Array.isArray(artInfo.collections)) continue;

      const artistName =
        cleanString(artInfo.artistName) ||
        [cleanString(data.firstName), cleanString(data.lastName)].filter(Boolean).join(" ") ||
        "ARTB2B Artist";

      for (const rawCol of artInfo.collections) {
        if (!rawCol || typeof rawCol !== "object") continue;
        const col = rawCol as Record<string, unknown>;
        const collectionName = cleanString(col.name) || "Collection";
        const artworks = Array.isArray(col.artworks) ? col.artworks : [];

        for (const rawArt of artworks) {
          if (!rawArt || typeof rawArt !== "object") continue;
          const a = rawArt as Record<string, unknown>;
          const imageUrl = cleanString(a.url) || cleanString(a.imageUrl);
          const title = cleanString(a.name);
          if (!imageUrl || !imageUrl.startsWith("http") || !title) continue;

          const sortMs = toMillis(a.dateAdded) || userCreatedMs;
          const width = cleanString(a.width);
          const height = cleanString(a.height);
          const dimensions = width && height ? `${width} × ${height} cm` : null;

          const rawPrice = cleanString(a.price);
          const price =
            a.isForSale && rawPrice && rawPrice !== "0" ? rawPrice : null;

          artworkCandidates.push({
            id: cleanString(a.artworkId) || `${doc.id}-${title}-${sortMs}`,
            title,
            artistName,
            collectionName,
            type: cleanString(a.type) || "Contemporary",
            technique: cleanString(a.technique),
            price,
            currencyCode: cleanString(a.currencyCode) || "GBP",
            dimensions,
            imageUrl,
            uploadedAt: sortMs ? new Date(sortMs).toISOString() : null,
            artistKey: doc.id,
            sortMs,
          });
        }
      }
    }

    // Sort venues newest first & deduplicate by id
    venueCandidates.sort((a, b) => b.sortMs - a.sortMs);
    const seenVenueIds = new Set<string>();
    const latestVenues: LatestVenueItem[] = [];
    for (const v of venueCandidates) {
      if (seenVenueIds.has(v.id)) continue;
      seenVenueIds.add(v.id);
      const { sortMs: _sortMs, ...venueItem } = v;
      void _sortMs;
      latestVenues.push(venueItem);
      if (latestVenues.length >= safeLimit) break;
    }

    // Sort artworks newest first, capping at 2 per artist for carousel variety
    artworkCandidates.sort((a, b) => b.sortMs - a.sortMs);
    const seenArtworkIds = new Set<string>();
    const artistCount = new Map<string, number>();
    const latestArtworks: LatestArtworkItem[] = [];
    const overflowArtworks: LatestArtworkItem[] = [];

    for (const a of artworkCandidates) {
      if (seenArtworkIds.has(a.id)) continue;
      seenArtworkIds.add(a.id);
      const { artistKey, sortMs: _sortMs, ...artItem } = a;
      void _sortMs;
      const count = artistCount.get(artistKey) ?? 0;
      if (count < 2) {
        artistCount.set(artistKey, count + 1);
        latestArtworks.push(artItem);
      } else {
        overflowArtworks.push(artItem);
      }
      if (latestArtworks.length >= safeLimit) break;
    }

    if (latestArtworks.length < safeLimit) {
      for (const extra of overflowArtworks) {
        latestArtworks.push(extra);
        if (latestArtworks.length >= safeLimit) break;
      }
    }

    const fallback = getFallbackPayload(safeLimit);
    const payload: LatestUploadsPayload = {
      venues: latestVenues.length > 0 ? latestVenues : fallback.venues,
      artworks: latestArtworks.length > 0 ? latestArtworks : fallback.artworks,
      source: latestVenues.length > 0 || latestArtworks.length > 0 ? "firestore" : "fallback",
      fetchedAt: new Date().toISOString(),
    };

    cachedResult = {
      limit: safeLimit,
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    };

    return payload;
  } catch (err) {
    console.error("Failed to fetch latest uploads from Firestore:", err);
    return getFallbackPayload(safeLimit);
  }
}
