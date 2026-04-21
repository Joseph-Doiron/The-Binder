import Image from 'next/image';
import type { ReactNode } from 'react';
import { capitalize, Detail } from '@/components/collection/detail-helpers';

interface PokemonCardDetailProps {
  data: Record<string, unknown>;
  quantitySlot?: ReactNode;
}

// Renders a full pokemontcg.io card response
export default function PokemonCardDetail({ data, quantitySlot }: PokemonCardDetailProps) {
  const name = data.name as string | undefined;
  const images = data.images as { small?: string; large?: string } | undefined;
  const hp = data.hp as string | undefined;
  const types = data.types as string[] | undefined;
  const supertype = data.supertype as string | undefined;
  const subtypes = data.subtypes as string[] | undefined;
  const evolvesFrom = data.evolvesFrom as string | undefined;
  const flavorText = data.flavorText as string | undefined;
  const attacks = data.attacks as Array<Record<string, unknown>> | undefined;
  const abilities = data.abilities as Array<Record<string, unknown>> | undefined;
  const weaknesses = data.weaknesses as Array<Record<string, unknown>> | undefined;
  const convertedRetreatCost = data.convertedRetreatCost as number | undefined;
  const rarity = data.rarity as string | undefined;
  const artist = data.artist as string | undefined;
  const number = data.number as string | undefined;
  const regulationMark = data.regulationMark as string | undefined;
  const legalities = data.legalities as Record<string, string> | undefined;
  const set = data.set as Record<string, unknown> | undefined;

  const imageUrl = images?.large ?? images?.small ?? null;

  return (
    <div className="space-y-6">
      {/* Card image + basic info */}
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {imageUrl && (
          <div className="relative aspect-5/7 w-full max-w-xs shrink-0 overflow-hidden rounded-lg">
            <Image
              src={imageUrl}
              alt={name ?? 'Pokémon card'}
              fill
              sizes="320px"
              className="object-contain"
            />
          </div>
        )}
        <div className="flex-1 space-y-3">
          {name && <h2 className="text-2xl font-bold text-foreground">{name}</h2>}
          {hp !== undefined && (
            <p className="text-sm text-foreground">
              <span className="font-medium">HP:</span> {hp}
            </p>
          )}
          {types && types.length > 0 && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Types:</span> {types.join(', ')}
            </p>
          )}
          {supertype && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Category:</span> {supertype}
            </p>
          )}
          {subtypes && subtypes.length > 0 && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Stage:</span> {subtypes.join(', ')}
            </p>
          )}
          {evolvesFrom && (
            <p className="text-sm text-foreground">
              <span className="font-medium">Evolves From:</span> {evolvesFrom}
            </p>
          )}
          {flavorText && (
            <div className="mt-2 rounded-md bg-muted/30 p-3">
              <p className="text-sm italic text-foreground">{flavorText}</p>
            </div>
          )}
          {quantitySlot}
        </div>
      </div>

      {/* Abilities */}
      {abilities && abilities.length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-semibold text-foreground">Abilities</h3>
          <div className="space-y-3">
            {abilities.map((ability, index) => {
              const abilName = ability.name as string | undefined;
              const abilText = ability.text as string | undefined;
              const abilType = ability.type as string | undefined;

              return (
                <div key={abilName ?? index} className="rounded-lg border border-border p-3">
                  <div className="flex items-center gap-2">
                    {abilType && (
                      <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {abilType}
                      </span>
                    )}
                    {abilName && <span className="font-semibold text-foreground">{abilName}</span>}
                  </div>
                  {abilText && <p className="mt-1 text-sm text-muted-foreground">{abilText}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Attacks */}
      {attacks && attacks.length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-semibold text-foreground">Attacks</h3>
          <div className="space-y-3">
            {attacks.map((attack, index) => {
              const atkName = attack.name as string | undefined;
              const atkCost = attack.cost as string[] | undefined;
              const atkDamage = attack.damage as string | number | undefined;
              const atkText = attack.text as string | undefined;

              return (
                <div key={atkName ?? index} className="rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {atkCost && atkCost.length > 0 && (
                      <span className="text-xs text-muted-foreground">[{atkCost.join(', ')}]</span>
                    )}
                    {atkName && <span className="font-semibold text-foreground">{atkName}</span>}
                    {atkDamage !== undefined && String(atkDamage) !== '' && (
                      <span className="ml-auto font-bold text-foreground">{String(atkDamage)}</span>
                    )}
                  </div>
                  {atkText && <p className="mt-1 text-sm text-muted-foreground">{atkText}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Weaknesses & Retreat */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {weaknesses && weaknesses.length > 0 && (
          <p>
            <span className="font-medium text-foreground">Weaknesses:</span>{' '}
            <span className="text-muted-foreground">
              {weaknesses
                .map((w) => {
                  const wType = w.type as string | undefined;
                  const wValue = w.value as string | undefined;
                  return wType ? `${wType}${wValue ? ` ${wValue}` : ''}` : null;
                })
                .filter(Boolean)
                .join(', ')}
            </span>
          </p>
        )}
        {convertedRetreatCost !== undefined && (
          <p>
            <span className="font-medium text-foreground">Retreat Cost:</span>{' '}
            <span className="text-muted-foreground">{convertedRetreatCost}</span>
          </p>
        )}
      </div>

      {/* Set info & metadata */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {set && (set.name as string | undefined) && (
          <Detail label="Set" value={set.name as string} />
        )}
        {number && (
          <Detail
            label="Number"
            value={
              set && typeof set.printedTotal === 'number'
                ? `${number}/${String(set.printedTotal)}`
                : number
            }
          />
        )}
        {rarity && <Detail label="Rarity" value={rarity} />}
        {artist && <Detail label="Illustrator" value={artist} />}
        {regulationMark && <Detail label="Regulation Mark" value={regulationMark} />}
      </div>

      {/* Legality */}
      {legalities && Object.keys(legalities).length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-semibold text-foreground">Format Legality</h3>
          <div className="flex flex-wrap gap-3 text-sm">
            {Object.entries(legalities).map(([format, status]) => {
              const isLegal = status === 'Legal';
              return (
                <div key={format} className="flex items-center gap-1.5">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${isLegal ? 'bg-green-500' : 'bg-red-500'}`}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-foreground">{capitalize(format)}</span>
                  <span className="text-muted-foreground">{status}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
