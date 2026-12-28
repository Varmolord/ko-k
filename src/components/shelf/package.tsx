import type { FoodIdea } from "@/lib/schemas";

/** Obecný obal nakreslený podle tvaru a barvy. Záměrně nenapodobuje žádnou značku. */
export function Package({ pack, className }: { pack: FoodIdea["pack"]; className?: string }) {
  const { color, accent } = pack;
  const shade = "rgba(0,0,0,.16)";
  return (
    <svg viewBox="0 0 100 130" className={className} aria-hidden focusable="false">
      {pack.shape === "tub" && (
        <>
          <path d="M14 62h72l-8 62a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z" fill={color} />
          <path d="M68 62h18l-8 62a6 6 0 0 1-6 6H62z" fill={shade} />
          <rect x="9" y="52" width="82" height="12" rx="4" fill={accent} />
          <circle cx="45" cy="95" r="17" fill={accent} />
        </>
      )}
      {pack.shape === "bag" && (
        <>
          <path d="M18 26c4 28 2 74-4 104h72c-6-30-8-76-4-104z" fill={color} />
          <path d="M70 26h12c-4 28-2 74 4 104H72c-4-34-6-70-2-104z" fill={shade} />
          <path d="M16 14h68v13H16z" fill={accent} />
          <path d="M20 14v13M28 14v13M36 14v13M44 14v13M52 14v13M60 14v13M68 14v13M76 14v13" stroke={color} strokeWidth="2" />
          <path d="M26 62h42v34H25z" fill={accent} />
        </>
      )}
      {pack.shape === "jar" && (
        <>
          <path d="M22 50h56c9 5 11 11 11 20v50a10 10 0 0 1-10 10H21a10 10 0 0 1-10-10V70c0-9 2-15 11-20z" fill={color} />
          <path d="M66 50h12c9 5 11 11 11 20v50a10 10 0 0 1-10 10H68c6-20 6-60-2-80z" fill={shade} />
          <rect x="18" y="34" width="64" height="16" rx="3" fill={accent} />
          <path d="M11 78h78v30H11z" fill={accent} />
        </>
      )}
      {pack.shape === "bottle" && (
        <>
          <path d="M41 14h18v28c0 12 15 16 15 34v46a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8V76c0-18 15-22 15-34z" fill={color} />
          <path d="M53 14h6v28c0 12 15 16 15 34v46a8 8 0 0 1-8 8h-9c6-22 6-60-1-82-3-9-3-24-3-34z" fill={shade} />
          <rect x="38" y="3" width="24" height="13" rx="3" fill={accent} />
          <path d="M26 80h48v28H26z" fill={accent} />
        </>
      )}
      {pack.shape === "bar" && (
        <>
          <path d="M22 28h56v102H22z" fill={color} />
          <path d="M66 28h12v102H66z" fill={shade} />
          <path d="M22 22l4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4v20H22z" fill={accent} />
          <path d="M33 60h22v52H33z" fill={accent} />
        </>
      )}
      {pack.shape === "carton" && (
        <>
          <path d="M18 48h64v82H18z" fill={color} />
          <path d="M18 48l12-24h40l12 24z" fill={accent} />
          <path d="M28 12h44v13H28z" fill={color} />
          <path d="M62 48h20v82H62z" fill={shade} />
          <path d="M27 66h27v44H27z" fill={accent} />
        </>
      )}
    </svg>
  );
}
