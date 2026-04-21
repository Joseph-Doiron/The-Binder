import Image from 'next/image';
import type { CollectionCardWithGame } from '@/types';

interface CardThumbnailProps {
  card: CollectionCardWithGame;
  onClick: () => void;
}

export default function CardThumbnail({ card, onClick }: CardThumbnailProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full overflow-hidden rounded-lg border border-border bg-background text-left transition-all duration-200 hover:scale-105 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="relative aspect-5/7 w-full bg-muted">
        {card.card_art ? (
          <Image
            src={card.card_art}
            alt={card.card_name ?? 'Card image'}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, (max-width: 1280px) 20vw, 16vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-3 text-center text-xs text-muted-foreground">
            {card.card_name ?? 'Unknown card'}
          </div>
        )}
      </div>
      <div className="p-2">
        <p className="line-clamp-2 text-sm font-semibold text-foreground">
          {card.card_name ?? card.card_id}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground"># Owned: {card.quantity}</p>
      </div>
    </button>
  );
}
