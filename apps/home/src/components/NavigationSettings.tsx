import type { CardSize } from '../lib/navigation';
import { NavigationDialog } from './NavigationDialog';

export function NavigationSettings({
  size,
  onSize,
  onClose,
  pending,
  sending,
  onRetry,
}: {
  size: CardSize;
  onSize: (value: CardSize) => void;
  onClose: () => void;
  pending: number;
  sending: boolean;
  onRetry: () => void;
}) {
  return (
    <NavigationDialog title="显示设置" onClose={onClose}>
      <fieldset className="size-settings">
        <legend>卡片大小</legend>
        <div className="size-options">
          {(
            [
              { value: 'large', label: '大', detail: '简介 · 网址 · 分类' },
              { value: 'medium', label: '中', detail: '简介 · 网址' },
              { value: 'small', label: '小', detail: '名称 · 语言' },
            ] as const
          ).map((option) => (
            <label key={option.value} className={size === option.value ? 'selected' : ''}>
              <input
                type="radio"
                name="card-size"
                value={option.value}
                checked={size === option.value}
                onChange={() => onSize(option.value)}
              />
              <span className={`size-preview size-preview--${option.value}`} aria-hidden="true" />
              <strong>{option.label}</strong>
              <small>{option.detail}</small>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="form-note">大小、最爱和个人网站仅保存在当前浏览器。</p>
      {pending > 0 && (
        <div className="pending-submissions">
          <p>{pending} 个网站尚未提交给站长。</p>
          <button className="quiet-button" disabled={sending} onClick={onRetry}>
            {sending ? '正在提交…' : '重试提交'}
          </button>
        </div>
      )}
      <div className="dialog-footer">
        <button className="primary-button" onClick={onClose}>
          完成
        </button>
      </div>
    </NavigationDialog>
  );
}
