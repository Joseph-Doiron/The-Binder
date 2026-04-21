# GleamVision API Reference

All returned image urls are from pokemontcg.io

Base URL: `http://<host>:8000`

All endpoints except `/health` require the header:
```
X-Internal-Key: <INTERNAL_API_KEY>
```
If `INTERNAL_API_KEY` is unset on the server, auth is skipped (dev only).

---

## POST /identify

Identify a single Pokémon card from a photo. The server will attempt to detect and perspective-correct the card automatically.

**Request**

`multipart/form-data`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `file` | image file | Yes | Card photo. JPEG, PNG, or WebP. Max 20 MB. |

**Response `200`**

```json
{
  "success": true,
  "card_detected": true,
  "confident": true,
  "top_matches": [
    {
      "card_id": "base1-4",
      "score": 0.9241,
      "name": "Charizard",
      "set_id": "base1",
      "number": "4",
      "supertype": "Pokémon",
      "subtypes": ["Stage 2"],
      "rarity": "Rare Holo",
      "types": ["Fire"],
      "images": {
        "small": "https://...",
        "large": "https://..."
      }
    }
  ],
  "message": "Card identified successfully."
}
```

| Field | Type | Description |
|-------|------|-------------|
| `success` | bool | Always `true` on a 200 response. |
| `card_detected` | bool | Whether OpenCV found and cropped a card in the image. `false` means the full image was used — accuracy may be lower. |
| `confident` | bool | `true` if the best match score is ≥ 0.60. If `false`, prompt the user to retake the photo. |
| `top_matches` | array | Up to 5 candidates, ordered by score descending. |
| `top_matches[].card_id` | string | Unique card identifier (e.g. `base1-4`). |
| `top_matches[].score` | float | Cosine similarity [0–1]. Higher is better. |
| `top_matches[].name` | string | Card name. |
| `top_matches[].set_id` | string | Set identifier (e.g. `base1`). |
| `top_matches[].number` | string | Card number within the set. |
| `top_matches[].supertype` | string | `Pokémon`, `Trainer`, or `Energy`. |
| `top_matches[].subtypes` | string[] | e.g. `["Stage 2"]`. May be empty. |
| `top_matches[].rarity` | string | e.g. `Rare Holo`. |
| `top_matches[].types` | string[] | e.g. `["Fire"]`. May be empty for non-Pokémon cards. |
| `top_matches[].images.small` | string | URL to small card image. |
| `top_matches[].images.large` | string | URL to full-size card image. |
| `message` | string | Human-readable status. Useful to surface directly to the user. |

---

## POST /identify_multi

Detect and identify all cards in a single photo (e.g. a binder page). Uses a YOLO detector to locate each card, then runs the embedder on each crop independently.

**Request**

`multipart/form-data`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `file` | image file | Yes | Photo containing one or more cards. JPEG, PNG, or WebP. Max 20 MB. |

**Response `200`**

```json
{
  "success": true,
  "cards_found": 2,
  "cards": [
    {
      "bbox": [120, 45, 210, 295],
      "confident": true,
      "top_matches": [ /* same structure as /identify */ ],
      "crop_b64": "<base64-encoded JPEG of this card's detected region>"
    }
  ]
}
```

| Field | Type | Description |
|-------|------|-------------|
| `success` | bool | Always `true` on a 200 response. |
| `cards_found` | int | Number of cards detected in the image. |
| `cards` | array | One entry per detected card. |
| `cards[].bbox` | int[4] | Bounding box in the original image: `[x, y, width, height]` in pixels. |
| `cards[].confident` | bool | Same confidence semantics as `/identify`. |
| `cards[].top_matches` | array | Same structure as `/identify` top_matches. |
| `cards[].crop_b64` | string | Base64-encoded JPEG of the detected card crop. Decode and display to show the user which physical card a result corresponds to. Usage: `data:image/jpeg;base64,<crop_b64>` |

**Error `503`** — Detector model not loaded on the server.

---

## GET /cards/{card_id}

Look up full metadata for a single card by its exact ID.

**Path parameter**

| Param | Description |
|-------|-------------|
| `card_id` | Exact card ID, e.g. `base1-4`. |

**Response `200`** — A single `CardData` object (same fields as a `top_matches` entry, without `score`).

**Error `404`** — Card ID not found.

---

## GET /cards

Search cards by metadata filters.

**Query parameters** (all optional)

| Param | Type | Description |
|-------|------|-------------|
| `name` | string | Substring match, case-insensitive. |
| `set_id` | string | Exact match, case-insensitive. |
| `number` | string | Exact match. |
| `supertype` | string | Exact match, case-insensitive. |
| `rarity` | string | Exact match, case-insensitive. |
| `type` | string | Exact match against any element of the types array, case-insensitive. |
| `limit` | int | Max results to return. Default `20`, max `250`. |

**Response `200`**

```json
{
  "count": 3,
  "results": [ /* array of CardData objects */ ]
}
```

---

## GET /health

Liveness check. No auth required.

**Response `200`**
```json
{ "status": "ok", "index_size": 18054 }
```

**Response `503`** — Server is still starting up.
