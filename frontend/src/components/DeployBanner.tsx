import { deployed } from "@/config";

export function DeployBanner() {
  if (deployed) return null;
  return (
    <div className="bg-copper px-4 py-2 text-center font-mono text-[12px] tracking-wider text-ink">
      CONTRACTS NOT DEPLOYED YET · RUN <b>make deploy</b> · THE ARENA REPLAY WORKS OFFLINE
    </div>
  );
}
