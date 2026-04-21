// Domain: GleamVision AI service types
// ML pipeline types, scan results, GleamVision request/response shapes, AI usage

/** A single card match returned by the GleamVision /identify endpoint. */
export interface GleamVisionMatch {
  card_id: string;
  score: number;
  name: string;
  set_id: string;
  number: string;
  supertype: string;
  subtypes: string[];
  rarity: string;
  types: string[];
  images: {
    small: string;
    large: string;
  };
}

/** Full response shape from the GleamVision POST /identify endpoint. */
export interface GleamVisionIdentifyResult {
  success: boolean;
  card_detected: boolean;
  confident: boolean;
  top_matches: GleamVisionMatch[];
  message: string;
}

/** A single card detection entry from the GleamVision POST /identify_multi endpoint. */
export interface GleamVisionMultiCard {
  /** Bounding box in the original image: [x, y, width, height] in pixels. */
  bbox: [number, number, number, number];
  confident: boolean;
  top_matches: GleamVisionMatch[];
  /** Base64-encoded JPEG crop of the detected card region. Use as `data:image/jpeg;base64,<crop_b64>`. */
  crop_b64: string;
}

/** Full response shape from the GleamVision POST /identify_multi endpoint. */
export interface GleamVisionMultiResult {
  success: boolean;
  cards_found: number;
  cards: GleamVisionMultiCard[];
}

/**
 * A card result from the GleamVision GET /cards endpoint.
 * Same shape as GleamVisionMatch but without a similarity score.
 */
export interface GleamVisionCardResult {
  card_id: string;
  name: string;
  set_id: string;
  number: string;
  supertype: string;
  subtypes: string[];
  rarity: string;
  types: string[];
  images: {
    small: string;
    large: string;
  };
}

/** A monthly AI identification usage record per user (`AiUsage` table). */
export interface AiUsage {
  usageId: number;
  userId: number;
  /** First day of the month this record covers (YYYY-MM-01). */
  month: string;
  count: number;
  createdAt: string;
  updatedAt: string;
}
