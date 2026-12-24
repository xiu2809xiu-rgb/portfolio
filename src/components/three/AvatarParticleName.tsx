'use client';

import { BrandParticleText } from '@/components/common/BrandParticleText';
import { cn } from '@/lib/utils';

/**
 * Particle wordmark sitting under the avatar.
 *
 * All the ParticleText quirks — font resolution, the hardcoded min-height, the
 * spring tuning — live in {@link BrandParticleText}, which the reboot sequence
 * shares. This only picks the size.
 *
 * The fallback is what the server sends. Where the particles will take over
 * (a fine pointer, motion allowed: the same test BrandParticleText makes once
 * it runs) it is already the particles' height and blank, so the hero does not
 * grow or change its words when they arrive; elsewhere it is the name in type.
 */
export function AvatarParticleName({ className }: { className?: string }) {
  return (
    <BrandParticleText
      text="richie koh"
      // The canvas sizes itself from this container, so it needs a real height.
      className={cn('h-[132px]', className)}
      fallback={
        <p
          className={cn(
            'flex items-center justify-center text-center font-heading text-2xl font-extrabold tracking-tight sm:text-3xl',
            'pointer-fine:motion-safe:invisible pointer-fine:motion-safe:h-[132px]',
            className,
          )}
        >
          Koh Shan Shun<span className="text-lime">.</span>
        </p>
      }
    />
  );
}
