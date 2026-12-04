import React, { useRef } from 'react';
import { Sheet } from '../../../design';
import { t } from '../../../i18n';
import type { PhotoSource } from '../../../utils/pickImage';
import { SheetAction } from './SheetAction';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Runs after the sheet is gone (the image picker cannot open over a sheet on iOS). */
  onPick: (source: PhotoSource) => void;
}

/** "Add a photo": Take photo / Choose from library. */
export function AddPhotoSheet({ visible, onClose, onPick }: Readonly<Props>) {
  const chosen = useRef<PhotoSource | null>(null);

  const choose = (source: PhotoSource) => {
    chosen.current = source;
    onClose();
  };

  const afterDismiss = () => {
    const source = chosen.current;
    chosen.current = null;
    if (source) onPick(source);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onDismiss={afterDismiss}
      title={t('editProfile.photos.addTitle')}
      closeLabel={t('common.close')}
    >
      <SheetAction icon="camera" label={t('photos.takePhoto')} onPress={() => choose('camera')} />
      <SheetAction icon="image" label={t('photos.fromLibrary')} onPress={() => choose('library')} />
    </Sheet>
  );
}
