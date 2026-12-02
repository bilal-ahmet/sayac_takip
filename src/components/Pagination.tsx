import { Button } from "./ui";

interface Props {
  page: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
}

export default function Pagination({ page, totalPages, onPrev, onNext }: Props) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm text-muted">
      <span className="tabular-nums">
        Sayfa {page} / {totalPages}
      </span>
      <div className="flex gap-2">
        <Button onClick={onPrev} disabled={page <= 1}>
          ← Önceki
        </Button>
        <Button onClick={onNext} disabled={page >= totalPages}>
          Sonraki →
        </Button>
      </div>
    </div>
  );
}
