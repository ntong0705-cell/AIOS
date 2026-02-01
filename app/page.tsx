import { TerminalScreen } from "@/components/terminal-screen";
import { SYSTEM_DASHBOARD } from "@/lib/data/ascii-ui";

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-8">
      <TerminalScreen content={SYSTEM_DASHBOARD} width={30} height={20} />
    </div>
  );
}