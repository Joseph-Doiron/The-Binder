import Image from 'next/image';
import type { ReactNode } from 'react';
import { capitalize, Detail } from '@/components/collection/detail-helpers';

interface MTGCardDetailProps {
  data: Record<string, unknown>;
  quantitySlot?: ReactNode;
}

// AI-assisted: renders a full Scryfall card response with all specified fields
export default function MTGCardDetail({ data, quantitySlot }: MTGCardDetailProps) {
  const name = data.name as string | undefined;
  const imageUris = data.image_uris as Record<string, string> | undefined;
  const cardFaces = data.card_faces as Array<Record<string, unknown>> | undefined;
  const typeLine = data.type_line as string | undefined;
  const oracleText = data.oracle_text as string | undefined;
  const manaCost = data.mana_cost as string | undefined;
  const cmc = data.cmc as number | undefined;
  const colors = data.colors as string[] | undefined;
  const power = data.power as string | undefined;
  const toughness = data.toughness as string | undefined;
  const keywords = data.keywords as string[] | undefined;
  const setName = data.set_name as string | undefined;
  const setType = data.set_type as string | undefined;
  const rarity = data.rarity as string | undefined;
  const collectorNumber = data.collector_number as string | undefined;
  const artist = data.artist as string | undefined;
  const releasedAt = data.released_at as string | undefined;
  const finishes = data.finishes as string[] | undefined;
  const reprint = data.reprint as boolean | undefined;
  const prices = data.prices as Record<string, string | null> | undefined;
  const legalities = data.legalities as Record<string, string> | undefined;
  const edhrecRank = data.edhrec_rank as number | undefined;

  // Determine image: prefer normal image_uris, fall back to first card_face image
  const imageUrl =
    imageUris?.normal ??
    imageUris?.large ??
    (cardFaces?.[0]?.image_uris as Record<string, string> | undefined)?.normal;

  return (
    <div className="space-y-6">
      {/* Card image + name */}
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {imageUrl && (
          <div className="relative aspect-5/7 w-full max-w-xs shrink-0 overflow-hidden rounded-lg">
            <Image
              src={imageUrl}
              alt={name ?? 'MTG card'}
              fill
              sizes="320px"
              className="object-contain"
            />
          </div>
        )}
        <div className="flex-1 space-y-3">
          {name && <h2 className="text-2xl font-bold text-foreground">{name}</h2>}
          {typeLine && <p className="text-sm text-muted-foreground">{typeLine}</p>}
          {manaCost && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Mana Cost:</span> {manaCost}
            </p>
          )}
          {cmc !== undefined && (
            <p className="text-sm text-foreground">
              <span className="font-medium">CMC:</span> {cmc}
            </p>
          )}
          {colors && colors.length > 0 && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Colors:</span> {colors.join(', ')}
            </p>
          )}
          {power !== undefined && toughness !== undefined && (
            <p className="text-sm text-foreground">
              <span className="font-medium">P/T:</span> {power}/{toughness}
            </p>
          )}
          {oracleText && (
            <div className="mt-2 rounded-md bg-muted/30 p-3">
              <p className="whitespace-pre-wrap text-sm text-foreground">{oracleText}</p>
            </div>
          )}
          {keywords && keywords.length > 0 && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Keywords:</span> {keywords.join(', ')}
            </p>
          )}
          {quantitySlot}
        </div>
      </div>

      {/* Card faces (dual-face cards) */}
      {cardFaces && cardFaces.length > 1 && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-foreground">Card Faces</h3>
          {cardFaces.map((face, index) => {
            const faceName = face.name as string | undefined;
            const faceType = face.type_line as string | undefined;
            const faceMana = face.mana_cost as string | undefined;
            const faceOracle = face.oracle_text as string | undefined;
            const facePower = face.power as string | undefined;
            const faceToughness = face.toughness as string | undefined;
            const faceImage = (face.image_uris as Record<string, string> | undefined)?.normal;

            return (
              <div key={faceName ?? index} className="rounded-lg border border-border p-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                  {faceImage && (
                    <div className="relative aspect-5/7 w-full max-w-50 shrink-0 overflow-hidden rounded-md">
                      <Image
                        src={faceImage}
                        alt={faceName ?? 'Card face'}
                        fill
                        sizes="200px"
                        className="object-contain"
                      />
                    </div>
                  )}
                  <div className="flex-1 space-y-2">
                    {faceName && (
                      <h4 className="text-base font-semibold text-foreground">{faceName}</h4>
                    )}
                    {faceType && <p className="text-sm text-muted-foreground">{faceType}</p>}
                    {faceMana && (
                      <p className="text-sm text-foreground">
                        <span className="font-medium">Mana Cost:</span> {faceMana}
                      </p>
                    )}
                    {faceOracle && (
                      <div className="rounded-md bg-muted/30 p-2">
                        <p className="whitespace-pre-wrap text-sm text-foreground">{faceOracle}</p>
                      </div>
                    )}
                    {facePower !== undefined && faceToughness !== undefined && (
                      <p className="text-sm text-foreground">
                        <span className="font-medium">P/T:</span> {facePower}/{faceToughness}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Set & printing info */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {setName && <Detail label="Set" value={setName} />}
        {setType && <Detail label="Set Type" value={setType} />}
        {rarity && <Detail label="Rarity" value={capitalize(rarity)} />}
        {collectorNumber && <Detail label="Collector #" value={collectorNumber} />}
        {artist && <Detail label="Artist" value={artist} />}
        {releasedAt && <Detail label="Released" value={releasedAt} />}
        {finishes && finishes.length > 0 && <Detail label="Finishes" value={finishes.join(', ')} />}
        {reprint !== undefined && <Detail label="Reprint" value={reprint ? 'Yes' : 'No'} />}
        {edhrecRank !== undefined && <Detail label="EDHREC Rank" value={String(edhrecRank)} />}
      </div>

      {/* Prices */}
      {prices && Object.keys(prices).length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-semibold text-foreground">Prices</h3>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            {Object.entries(prices).map(([key, value]) =>
              value !== null ? (
                <Detail key={key} label={formatPriceLabel(key)} value={`$${value}`} />
              ) : null
            )}
          </div>
        </div>
      )}

      {/* Legalities */}
      {legalities && Object.keys(legalities).length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-semibold text-foreground">Legalities</h3>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            {Object.entries(legalities).map(([format, status]) => (
              <div key={format} className="flex items-center gap-2">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    status === 'legal'
                      ? 'bg-green-500'
                      : status === 'restricted'
                        ? 'bg-amber-500'
                        : status === 'banned'
                          ? 'bg-red-500'
                          : 'bg-muted-foreground/40'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-medium text-foreground">{formatKey(format)}</span>
                <span className="text-muted-foreground">{formatKey(status)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function formatKey(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatPriceLabel(key: string): string {
  return key
    .replace(/^usd_/, 'USD ')
    .replace(/^usd$/, 'USD')
    .replace(/^eur$/, 'EUR')
    .replace(/^tix$/, 'MTGO Tix')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
