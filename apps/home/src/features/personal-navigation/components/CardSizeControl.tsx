import { Button } from '@poe2-page/ui/button';
import type { CardSize } from '../../../types/navigation.ts';

const sizes = [
  { value: 'large', label: '大', detail: '简介、网址、分类与功能', columns: 1 },
  { value: 'medium', label: '中', detail: '简介、区服、使用提示与网址', columns: 2 },
  { value: 'small', label: '小', detail: '名称与语言', columns: 3 },
] as const;

export function CardSizeControl({
  size,
  onSize,
}: {
  size: CardSize;
  onSize: (size: CardSize) => void;
}) {
  return (
    <div className="card-size-control" role="group" aria-label="卡片大小">
      {sizes.map((option) => (
        <Button
          key={option.value}
          type="button"
          className="size-control-button"
          aria-label={`${option.label}卡片`}
          aria-pressed={size === option.value}
          title={`${option.label}卡片：${option.detail}`}
          onClick={() => onSize(option.value)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            {Array.from({ length: option.columns * 2 }, (_, index) => {
              const width = 18 / option.columns - 2;
              return (
                <rect
                  key={index}
                  x={4 + (index % option.columns) * (width + 2)}
                  y={4 + Math.floor(index / option.columns) * 9}
                  width={width}
                  height="7"
                  rx="1"
                />
              );
            })}
          </svg>
          <span>{option.label}</span>
        </Button>
      ))}
    </div>
  );
}
