import Image from 'next/image';
import type { ReactNode } from 'react';
import { capitalize } from '@/components/collection/detail-helpers';

interface YGOCardDetailProps {
  data: Record<string, unknown>;
  quantitySlot?: ReactNode;
}

// AI-assisted: renders a full YGOPRODeck card response with all specified fields
export default function YGOCardDetail({ data, quantitySlot }: YGOCardDetailProps) {
  const name = data.name as string | undefined;
  const type = data.type as string | undefined;
  const desc = data.desc as string | undefined;
  const race = data.race as string | undefined;
  const attribute = data.attribute as string | undefined;
  const atk = data.atk as number | undefined;
  const def = data.def as number | undefined;
  const level = data.level as number | undefined;
  const frameType = data.frameType as string | undefined;
  const cardImages = data.card_images as Array<Record<string, unknown>> | undefined;
  const cardSets = data.card_sets as Array<Record<string, string>> | undefined;
  const cardPrices = data.card_prices as Array<Record<string, string>> | undefined;

  const imageUrl = cardImages?.[0]?.image_url as string | undefined;

  return (
    <div className="space-y-6">
      {/* Card image + basic info */}
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {imageUrl && (
          <div className="relative aspect-[59/86] w-full max-w-xs shrink-0 overflow-hidden rounded-lg">
            <Image
              src={imageUrl}
              alt={name ?? 'Yu-Gi-Oh! card'}
              fill
              sizes="320px"
              className="object-contain"
            />
          </div>
        )}
        <div className="flex-1 space-y-3">
          {name && <h2 className="text-2xl font-bold text-foreground">{name}</h2>}
          {type && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Card Type:</span> {type}
            </p>
          )}
          {frameType && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Frame Type:</span> {capitalize(frameType)}
            </p>
          )}
          {attribute && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Attribute:</span> {attribute}
            </p>
          )}
          {level !== undefined && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Level/Rank:</span> {level}
            </p>
          )}
          {race && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Race/Subtype:</span> {race}
            </p>
          )}
          <div className="flex gap-4">
            {atk !== undefined && (
              <p className="text-sm text-foreground">
                <span className="font-medium">ATK:</span> {atk}
              </p>
            )}
            {def !== undefined && (
              <p className="text-sm text-foreground">
                <span className="font-medium">DEF:</span> {def}
              </p>
            )}
          </div>
          {desc && (
            <div className="mt-2 rounded-md bg-muted/30 p-3">
              <p className="whitespace-pre-wrap text-sm text-foreground">{desc}</p>
            </div>
          )}
          {quantitySlot}
        </div>
      </div>

      {/* Card sets / printings */}
      {cardSets && cardSets.length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-semibold text-foreground">Printings</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="pb-2 pr-4 font-medium text-muted-foreground">Set Name</th>
                  <th className="pb-2 pr-4 font-medium text-muted-foreground">Code</th>
                  <th className="pb-2 font-medium text-muted-foreground">Rarity</th>
                </tr>
              </thead>
              <tbody>
                {cardSets.map((set, index) => (
                  <tr key={`${set.set_code}-${index}`} className="border-b border-border/50">
                    <td className="py-1.5 pr-4 text-foreground">{set.set_name}</td>
                    <td className="py-1.5 pr-4 text-muted-foreground">{set.set_code}</td>
                    <td className="py-1.5 text-muted-foreground">{set.set_rarity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Prices */}
      {cardPrices && cardPrices.length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-semibold text-foreground">Prices</h3>
          {cardPrices.map((priceSet, index) => {
            const entries = Object.entries(priceSet).filter(
              ([, value]) => value !== '0.00' && value !== '0' && value !== ''
            );
            if (entries.length === 0) return null;

            return (
              <div key={index} className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                {entries.map(([key, value]) => (
                  <p key={key}>
                    <span className="font-medium text-foreground">{formatPriceLabel(key)}:</span>{' '}
                    <span className="text-muted-foreground">${value}</span>
                  </p>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function formatPriceLabel(key: string): string {
  const labels: Record<string, string> = {
    tcgplayer_price: 'TCGPlayer',
    cardmarket_price: 'Cardmarket',
    ebay_price: 'eBay',
    amazon_price: 'Amazon',
    coolstuffinc_price: 'CoolStuffInc',
  };
  return labels[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
