import { CakeSlice, Sparkles } from 'lucide-react';

export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white shadow-md shadow-amber-900/20">
        <CakeSlice className="h-5 w-5" />
        <Sparkles className="absolute -right-1 -top-1 h-3.5 w-3.5 fill-amber-200 text-amber-500" />
      </div>
      <div>
        <div className="text-sm font-bold tracking-tight text-stone-900">BakeCraft</div>
        <div className="text-[11px] font-medium text-stone-500">Shop Owner Portal</div>
      </div>
    </div>
  );
}
