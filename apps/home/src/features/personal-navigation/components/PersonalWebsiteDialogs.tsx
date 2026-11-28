import { Button } from '@poe2-page/ui/button';
import { NavigationDialog } from '../../../components/NavigationDialog';
import type { Website } from '../../../types/navigation';
import type { useNavigation } from '../hooks/useNavigation';
import { AddWebsiteDialog } from './AddWebsiteDialog';

interface Props {
  dialog: 'add' | null;
  setDialog: (dialog: 'add' | null) => void;
  removing: Website | null;
  setRemoving: (website: Website | null) => void;
  navigation: ReturnType<typeof useNavigation>;
}

export function PersonalWebsiteDialogs({
  dialog,
  setDialog,
  removing,
  setRemoving,
  navigation,
}: Props) {
  return (
    <>
      {dialog === 'add' && (
        <AddWebsiteDialog onClose={() => setDialog(null)} onAdd={navigation.addWebsite} />
      )}
      {removing && (
        <NavigationDialog title="删除个人网站" onClose={() => setRemoving(null)}>
          <p className="delete-message">
            从此浏览器删除「{removing.title}」？提交给站长的记录不会同时删除。
          </p>
          <div className="dialog-footer">
            <Button className="quiet-button" onClick={() => setRemoving(null)}>
              取消
            </Button>
            <Button
              className="primary-button"
              onClick={() => {
                navigation.removeWebsite(removing.id);
                setRemoving(null);
              }}
            >
              确认删除
            </Button>
          </div>
        </NavigationDialog>
      )}
    </>
  );
}
