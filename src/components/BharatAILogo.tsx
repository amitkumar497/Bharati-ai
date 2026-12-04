interface BharatAILogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function BharatAILogo({
  size = 32,
  showWordmark = true,
  className = '',
}: BharatAILogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        style={{ width: size, height: size }}
        className="relative shrink-0 overflow-hidden rounded-[22%] shadow-sm ring-1 ring-slate-900/10 dark:ring-white/15 bg-[#04145C]"
      >
        <img
          src="/assets/aistudio/image_96fe0646.png"
          alt="BharatAI"
          width={size}
          height={size}
          className="w-full h-full object-cover scale-[1.04]"
          decoding="async"
        />
      </div>

      {showWordmark && (
        <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-white">
          Bharat<span className="text-[#087BFF]">AI</span>
        </span>
      )}
    </div>
  );
}
