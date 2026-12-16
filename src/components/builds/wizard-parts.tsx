import { Cpu } from "lucide-react";
import Link from "next/link";
import type { BuildRequest } from "@/lib/types";

/** The parts a request was sent with from the PC Toplama Sihirbazı, and a link that reopens them there. */
export const WizardParts = ({ build }: { build: BuildRequest }) => {
  if (!build.parts || build.parts.length === 0) return null;
  return (
    <div className="mt-3 rounded-lg border border-line p-3">
      <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
        <Cpu className="size-3.5" aria-hidden />
        Sihirbazda Seçilen Parçalar
      </p>
      <ul className="mt-2 flex flex-col gap-0.5 text-sm">
        {build.parts.map((part) => (
          <li key={`${part.slot}-${part.name}`}>{part.name}</li>
        ))}
      </ul>
      {build.wizard && (
        <Link href={`/pc-toplama/?${build.wizard}`} target="_blank" className="mt-2 inline-block text-sm font-semibold underline underline-offset-2">
          Sihirbazda aç
        </Link>
      )}
    </div>
  );
};
